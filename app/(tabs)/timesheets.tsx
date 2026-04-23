import { supabase } from "@/lib/supabase";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { Card } from '../../components/Card';
import { ThemedText } from '../../components/themed-text';
import { LogoHeader } from '../../components/LogoHeader';
import { ScreenBackground } from '../../components/ScreenBackground';

type PayrollPeriod = {
  id: string;
  start_date: string;
  end_date: string;
  pay_date?: string | null;
  status?: string | null;
};

type TimeLog = {
  id: string;
  employee_id: string;
  action: "clock_in" | "clock_out";
  created_at: string;
  location_label?: string | null;
  status?: string | null;
};

type SessionRow = {
  id: string;
  dateLabel: string;
  clockIn: string;
  clockOut: string;
  hours: number;
  locationLabel: string;
  status?: string | null;
};

function formatDateLabel(date: string) {
  return new Date(date).toLocaleDateString("en-CA", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatTimeLabel(date: string) {
  return new Date(date).toLocaleTimeString("en-CA", {
    hour: "numeric",
    minute: "2-digit",
  });
}

function hoursToLabel(totalHours: number) {
  const totalMinutes = Math.round(totalHours * 60);
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${hrs}h ${mins}m`;
}

function getStatusColor(status?: string | null) {
  switch (status) {
    case "approved":
      return "#10B981";
    case "rejected":
      return "#EF4444";
    case "pending":
      return "#F59E0B";
    default:
      return "#6B7280";
  }
}

function getStatusLabel(status?: string | null) {
  switch (status) {
    case "approved":
      return "Approved ✓";
    case "rejected":
      return "Rejected";
    case "pending":
    case null:
    case undefined:
      return "Draft";
    default:
      return status;
  }
}

function getSessionStatusColor(status?: string | null) {
  switch (status) {
    case "approved":
      return "#10B981";
    case "rejected":
      return "#EF4444";
    default:
      return "#9CA3AF";
  }
}

function buildSessions(logs: TimeLog[]): SessionRow[] {
  const sorted = [...logs].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );

  const sessions: SessionRow[] = [];
  let openClockIn: TimeLog | null = null;

  for (const log of sorted) {
    if (log.action === "clock_in") {
      openClockIn = log;
      continue;
    }

    if (log.action === "clock_out" && openClockIn) {
      const start = new Date(openClockIn.created_at).getTime();
      const end = new Date(log.created_at).getTime();

      if (end > start) {
        const hours = (end - start) / (1000 * 60 * 60);

        sessions.push({
          id: `${openClockIn.id}-${log.id}`,
          dateLabel: formatDateLabel(openClockIn.created_at),
          clockIn: formatTimeLabel(openClockIn.created_at),
          clockOut: formatTimeLabel(log.created_at),
          hours,
          locationLabel:
            openClockIn.location_label ||
            log.location_label ||
            "No location recorded",
          status: openClockIn.status ?? log.status ?? "pending",
        });
      }

      openClockIn = null;
    }
  }

  return sessions.sort(
    (a, b) =>
      new Date(b.dateLabel).getTime() - new Date(a.dateLabel).getTime()
  );
}

export default function TimesheetsScreen() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [workerName, setWorkerName] = useState("Worker Name");
  const [currentPeriod, setCurrentPeriod] = useState<PayrollPeriod | null>(null);
  const [previousPeriod, setPreviousPeriod] = useState<PayrollPeriod | null>(null);
  const [logs, setLogs] = useState<TimeLog[]>([]);
  const [previousLogs, setPreviousLogs] = useState<TimeLog[]>([]);
  const [errorMessage, setErrorMessage] = useState("");

  async function loadScreen() {
    setErrorMessage("");
    try {
      // Fetch employeeRow first
      const { data: userData, error: userError } = await supabase.auth.getUser();
      const user = userData?.user;
      if (userError || !user) throw new Error(userError?.message || "No authenticated user found.");
      const { data: employeeRow, error: employeeError } = await supabase
        .from("employees")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();
      if (employeeError || !employeeRow) throw new Error(employeeError?.message || "Employee profile not found.");

      const today = new Date().toISOString().slice(0, 10);

      const { data: period, error: periodError } = await supabase
        .from("payroll_periods")
        .select("id, start_date, end_date, pay_date, status")
        .lte("start_date", today)
        .gte("end_date", today)
        .order("start_date", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (periodError) throw periodError;

      if (!period) {
        setCurrentPeriod(null);
        setLogs([]);
        return;
      }

      setCurrentPeriod(period);

      const startIso = `${period.start_date}T00:00:00.000Z`;
      const endIso = `${period.end_date}T23:59:59.999Z`;

      const { data: timeLogs, error: timeLogsError } = await supabase
        .from("worker_time_logs")
        .select("id, employee_id, action, created_at, location_label, status")
        .eq("employee_id", employeeRow.id)
        .in("action", ["clock_in", "clock_out"])
        .gte("created_at", startIso)
        .lte("created_at", endIso)
        .order("created_at", { ascending: true });

      if (timeLogsError) throw timeLogsError;

      setLogs((timeLogs || []) as TimeLog[]);

      // Fetch previous pay period
      const { data: prevPeriod, error: prevPeriodError } = await supabase
        .from("payroll_periods")
        .select("id, start_date, end_date, pay_date, status")
        .lt("end_date", period.start_date)
        .order("end_date", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (prevPeriodError) throw prevPeriodError;

      if (prevPeriod) {
        setPreviousPeriod(prevPeriod);

        const prevStartIso = `${prevPeriod.start_date}T00:00:00.000Z`;
        const prevEndIso = `${prevPeriod.end_date}T23:59:59.999Z`;

        const { data: prevTimeLogs, error: prevTimeLogsError } = await supabase
          .from("worker_time_logs")
          .select("id, employee_id, action, created_at, location_label, status")
          .eq("employee_id", employeeRow.id)
          .in("action", ["clock_in", "clock_out"])
          .gte("created_at", prevStartIso)
          .lte("created_at", prevEndIso)
          .order("created_at", { ascending: true });

        if (prevTimeLogsError) throw prevTimeLogsError;

        setPreviousLogs((prevTimeLogs || []) as TimeLog[]);
      } else {
        setPreviousPeriod(null);
        setPreviousLogs([]);
      }
    } catch (error) {
      setErrorMessage(error?.message || "Failed to load timesheets.");
      setLogs([]);
    }
  }

  useEffect(() => {
    async function init() {
      setLoading(true);
      await loadScreen();
      setLoading(false);
    }

    void init();
  }, []);

  async function onRefresh() {
    setRefreshing(true);
    await loadScreen();
    setRefreshing(false);
  }

  const sessions = useMemo(() => buildSessions(logs), [logs]);

  const totalHours = useMemo(() => {
    return sessions.reduce((sum, row) => sum + row.hours, 0);
  }, [sessions]);

  const previousSessions = useMemo(() => buildSessions(previousLogs), [previousLogs]);

  const previousTotalHours = useMemo(() => {
    return previousSessions.reduce((sum, row) => sum + row.hours, 0);
  }, [previousSessions]);

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" />
        <ThemedText style={styles.loadingText}>Loading timesheets...</ThemedText>
      </View>
    );
  }

  return (
    <ScreenBackground>
    <ScrollView
      style={[styles.container, { backgroundColor: 'transparent' }]}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      <LogoHeader />
      <Card style={styles.headerCard}>
        <ThemedText type="title" style={styles.title}>Timesheets</ThemedText>
        <ThemedText type="subtitle" style={styles.subtitle}>{workerName}</ThemedText>
      </Card>

      <Card style={styles.card}>
        {currentPeriod ? (
          <>
            <ThemedText style={styles.sectionLabel}>Current Pay Period</ThemedText>
            <ThemedText style={styles.periodText}>
              {currentPeriod.start_date} to {currentPeriod.end_date}
            </ThemedText>
            <View style={styles.statusRow}>
              <View style={styles.hoursContainer}>
                <ThemedText style={styles.totalHours}>Total Hours: {hoursToLabel(totalHours)}</ThemedText>
              </View>
              <View
                style={[
                  styles.statusBadge,
                  { backgroundColor: getStatusColor(currentPeriod.status) },
                ]}
              >
                <ThemedText style={styles.statusBadgeText}>{getStatusLabel(currentPeriod.status)}</ThemedText>
              </View>
            </View>
          </>
        ) : (
          <ThemedText style={styles.periodText}>No active pay period found.</ThemedText>
        )}
      </Card>

      {errorMessage ? (
        <Card style={styles.card}>
          <ThemedText style={styles.noticeText}>{errorMessage}</ThemedText>
        </Card>
      ) : null}

      {!currentPeriod ? (
        <Card style={styles.card}>
          <ThemedText style={styles.emptyText}>No pay period available right now.</ThemedText>
        </Card>
      ) : sessions.length === 0 ? (
        <Card style={styles.card}>
          <ThemedText style={styles.emptyText}>
            No timesheets found for this pay period.
          </ThemedText>
        </Card>
      ) : (
        <View style={styles.list}>
          {sessions.map((session) => (
            <Card key={session.id} style={styles.card}>
              <ThemedText style={styles.cardDate}>{session.dateLabel}</ThemedText>

              <View style={styles.row}>
                <ThemedText style={styles.label}>Clock in</ThemedText>
                <ThemedText style={styles.value}>{session.clockIn}</ThemedText>
              </View>

              <View style={styles.row}>
                <ThemedText style={styles.label}>Clock out</ThemedText>
                <ThemedText style={styles.value}>{session.clockOut}</ThemedText>
              </View>

              <View style={styles.row}>
                <ThemedText style={styles.label}>Hours</ThemedText>
                <ThemedText style={styles.value}>{session.hours.toFixed(2)} hrs</ThemedText>
              </View>

              <View style={styles.row}>
                <ThemedText style={styles.label}>Location</ThemedText>
                <ThemedText style={styles.value}>{session.locationLabel}</ThemedText>
              </View>

              <View style={[styles.sessionStatusBadge, { backgroundColor: getSessionStatusColor(session.status) }]}>
                <ThemedText style={styles.sessionStatusText}>{getStatusLabel(session.status)}</ThemedText>
              </View>
            </Card>
          ))}
        </View>
      )}

      {previousPeriod && (
        <Card style={styles.card}>
          <ThemedText style={styles.sectionLabel}>Previous Pay Period</ThemedText>
          <ThemedText style={styles.periodText}>
            {previousPeriod.start_date} to {previousPeriod.end_date}
          </ThemedText>
          <View style={styles.summaryCard}>
            <ThemedText style={styles.summaryLabel}>Total Hours</ThemedText>
            <ThemedText style={styles.summaryValue}>{hoursToLabel(previousTotalHours)}</ThemedText>
          </View>
        </Card>
      )}
    </ScrollView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  content: {
    padding: 16,
    gap: 16,
    paddingBottom: 40,
  },
  headerCard: {
    backgroundColor: "#ffffff",
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    color: "#0f172a",
  },
  subtitle: {
    marginTop: 8,
    fontSize: 14,
    color: "#64748b",
  },
  subtitle: {
    fontSize: 16,
    color: "#666",
    marginBottom: 8,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: "#4b5563",
    marginTop: 12,
    marginBottom: 4,
  },
  periodText: {
    fontSize: 15,
    color: "#777",
    marginBottom: 18,
  },
  statusRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 28,
    gap: 12,
  },
  hoursContainer: {
    flex: 1,
  },
  statusBadge: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    minWidth: 120,
  },
  statusBadgeText: {
    color: "#FFF",
    fontSize: 12,
    fontWeight: "600",
    textAlign: "center",
  },
  totalHours: {
    fontSize: 22,
    fontWeight: "700",
    color: "#111",
    marginBottom: 28,
  },
  sessionStatusBadge: {
    alignSelf: "flex-start",
    marginTop: 10,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  sessionStatusText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "600",
  },
  noticeBox: {
    backgroundColor: "#FFF4E5",
    borderColor: "#FFD8A8",
    borderWidth: 1,
    padding: 14,
    borderRadius: 12,
    marginBottom: 18,
  },
  noticeText: {
    color: "#8A5A00",
    fontSize: 14,
  },
  emptyText: {
    fontSize: 16,
    color: "#666",
    marginTop: 16,
  },
  list: {
    gap: 14,
  },
  card: {
    backgroundColor: "#FFF",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E7E7E7",
  },
  cardDate: {
    fontSize: 17,
    fontWeight: "700",
    color: "#111",
    marginBottom: 12,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 8,
  },
  label: {
    fontSize: 14,
    color: "#666",
    flex: 1,
  },
  value: {
    fontSize: 14,
    color: "#111",
    fontWeight: "500",
    flex: 1,
    textAlign: "right",
  },
  previousPeriodSection: {
    marginTop: 32,
    paddingTop: 24,
    borderTopWidth: 1,
    borderTopColor: "#E7E7E7",
  },
  summaryCard: {
    backgroundColor: "#F9F9F9",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E7E7E7",
  },
  summaryLabel: {
    fontSize: 14,
    color: "#666",
    marginBottom: 8,
  },
  summaryValue: {
    fontSize: 22,
    fontWeight: "700",
    color: "#111",
  },
});