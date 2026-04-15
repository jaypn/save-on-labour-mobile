import { supabase } from "@/lib/supabase";
import { useEffect, useMemo, useState } from "react";
import {
    ActivityIndicator,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from "react-native";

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
};

type SessionRow = {
  id: string;
  dateLabel: string;
  clockIn: string;
  clockOut: string;
  hours: number;
  locationLabel: string;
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
  const [logs, setLogs] = useState<TimeLog[]>([]);
  const [errorMessage, setErrorMessage] = useState("");

  async function loadScreen() {
    setErrorMessage("");

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) throw userError;
      if (!user) throw new Error("No logged-in user found.");

      const { data: employee, error: employeeError } = await supabase
        .from("employees")
        .select("id, first_name, last_name")
        .eq("email", user.email)
        .single();

      if (employeeError || !employee) {
        throw new Error("Employee profile not found.");
      }

      const fullName =
        `${employee.first_name || ""} ${employee.last_name || ""}`.trim() ||
        "Worker Name";

      setWorkerName(fullName);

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
        .select("id, employee_id, action, created_at, location_label")
        .eq("employee_id", employee.id)
        .in("action", ["clock_in", "clock_out"])
        .gte("created_at", startIso)
        .lte("created_at", endIso)
        .order("created_at", { ascending: true });

      if (timeLogsError) throw timeLogsError;

      setLogs((timeLogs || []) as TimeLog[]);
    } catch (error: any) {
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

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" />
        <Text style={styles.loadingText}>Loading timesheets...</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      <Text style={styles.title}>Timesheets</Text>
      <Text style={styles.subtitle}>{workerName}</Text>

      {currentPeriod ? (
        <Text style={styles.periodText}>
          Current Pay Period: {currentPeriod.start_date} to {currentPeriod.end_date}
        </Text>
      ) : (
        <Text style={styles.periodText}>No active pay period found.</Text>
      )}

      <Text style={styles.totalHours}>Total Hours: {hoursToLabel(totalHours)}</Text>

      {errorMessage ? (
        <View style={styles.noticeBox}>
          <Text style={styles.noticeText}>{errorMessage}</Text>
        </View>
      ) : null}

      {!currentPeriod ? (
        <Text style={styles.emptyText}>No pay period available right now.</Text>
      ) : sessions.length === 0 ? (
        <Text style={styles.emptyText}>
          No timesheets found for this pay period.
        </Text>
      ) : (
        <View style={styles.list}>
          {sessions.map((session) => (
            <View key={session.id} style={styles.card}>
              <Text style={styles.cardDate}>{session.dateLabel}</Text>

              <View style={styles.row}>
                <Text style={styles.label}>Clock in</Text>
                <Text style={styles.value}>{session.clockIn}</Text>
              </View>

              <View style={styles.row}>
                <Text style={styles.label}>Clock out</Text>
                <Text style={styles.value}>{session.clockOut}</Text>
              </View>

              <View style={styles.row}>
                <Text style={styles.label}>Hours</Text>
                <Text style={styles.value}>{session.hours.toFixed(2)} hrs</Text>
              </View>

              <View style={styles.row}>
                <Text style={styles.label}>Location</Text>
                <Text style={styles.value}>{session.locationLabel}</Text>
              </View>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F5F5F5",
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  centered: {
    flex: 1,
    backgroundColor: "#F5F5F5",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    color: "#666",
  },
  title: {
    fontSize: 26,
    fontWeight: "700",
    color: "#111",
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: "#666",
    marginBottom: 8,
  },
  periodText: {
    fontSize: 15,
    color: "#777",
    marginBottom: 18,
  },
  totalHours: {
    fontSize: 22,
    fontWeight: "700",
    color: "#111",
    marginBottom: 28,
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
});