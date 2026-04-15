import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { supabase } from "../../lib/supabase";

type Employee = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  jobsite_id?: string | null;
};

type Jobsite = {
  id: string;
  name: string;
  address: string;
};

type FlhaHazardItem = {
  id: string;
  sort_order: number;
  category: string | null;
  hazard_text: string;
  control_text: string | null;
  ppe_text: string | null;
  responsible_party: string | null;
  stop_work_required: boolean;
};

type FlhaForm = {
  id: string;
  form_date: string;
  version: number;
  work_scope: string | null;
  weather: string | null;
  crew_size_estimate: number | null;
  notes: string | null;
  published_at: string | null;
  flha_hazard_items: FlhaHazardItem[];
};

function getTodayLocalDate() {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60 * 1000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 10);
}

function fullName(employee: Employee | null) {
  if (!employee) return "";
  return `${employee.first_name ?? ""} ${employee.last_name ?? ""}`.trim();
}

export default function FlhaScreen() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [employee, setEmployee] = useState<Employee | null>(null);
  const [jobsite, setJobsite] = useState<Jobsite | null>(null);
  const [form, setForm] = useState<FlhaForm | null>(null);
  const [alreadyAcked, setAlreadyAcked] = useState(false);

  const [ackName, setAckName] = useState("");
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [submittingAck, setSubmittingAck] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function getCurrentEmployee() {
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      throw new Error("No logged-in user found.");
    }

    // Primary lookup via user_id (schema canonical). Fallback to email for legacy rows.
    const { data: byUserId } = await supabase
      .from("employees")
      .select("id, first_name, last_name, email, jobsite_id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (byUserId) return byUserId as Employee;

    if (!user.email) throw new Error("No employee profile found.");

    const { data: byEmail, error: byEmailError } = await supabase
      .from("employees")
      .select("id, first_name, last_name, email, jobsite_id")
      .eq("email", user.email)
      .maybeSingle();

    if (byEmailError || !byEmail) {
      throw new Error("No employee profile found.");
    }

    return byEmail as Employee;
  }

  const loadFlha = useCallback(async () => {
    setErrorMessage("");

    const worker = await getCurrentEmployee();
    setEmployee(worker);
    setAckName((prev) => prev || fullName(worker));

    let resolvedJobsiteId: string | null = null;

    const { data: assignment, error: assignmentError } = await supabase
      .from("employee_projects")
      .select("project_id")
      .eq("employee_id", worker.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!assignmentError && assignment?.project_id) {
      const { data: project, error: projectError } = await supabase
        .from("projects")
        .select("jobsite_id")
        .eq("id", assignment.project_id)
        .maybeSingle();

      if (!projectError && project?.jobsite_id) {
        resolvedJobsiteId = project.jobsite_id;
      }
    }

    // Fallback for legacy worker assignment model.
    if (!resolvedJobsiteId && worker.jobsite_id) {
      resolvedJobsiteId = worker.jobsite_id;
    }

    if (!resolvedJobsiteId) {
      setJobsite(null);
      setForm(null);
      setAlreadyAcked(false);
      setErrorMessage("No assigned jobsite found for this worker account.");
      return;
    }

    const { data: site, error: siteError } = await supabase
      .from("jobsites")
      .select("id, name, address")
      .eq("id", resolvedJobsiteId)
      .maybeSingle();

    if (siteError || !site) {
      setJobsite(null);
      setForm(null);
      setAlreadyAcked(false);
      return;
    }

    setJobsite(site as Jobsite);

    const today = getTodayLocalDate();

    const { data: todaysForm, error: formError } = await supabase
      .from("flha_forms")
      .select(
        "id, form_date, version, work_scope, weather, crew_size_estimate, notes, published_at, flha_hazard_items(id, sort_order, category, hazard_text, control_text, ppe_text, responsible_party, stop_work_required)"
      )
      .eq("jobsite_id", site.id)
      .eq("form_date", today)
      .eq("status", "published")
      .maybeSingle();

    if (formError || !todaysForm) {
      setForm(null);
      setAlreadyAcked(false);
      return;
    }

    const sortedItems = [...((todaysForm.flha_hazard_items || []) as FlhaHazardItem[])].sort(
      (a, b) => a.sort_order - b.sort_order
    );

    setForm({ ...(todaysForm as FlhaForm), flha_hazard_items: sortedItems });

    const { data: existingAck } = await supabase
      .from("flha_acknowledgements")
      .select("id")
      .eq("flha_id", todaysForm.id)
      .eq("employee_id", worker.id)
      .maybeSingle();

    setAlreadyAcked(Boolean(existingAck));
  }, []);

  useEffect(() => {
    async function init() {
      setLoading(true);
      try {
        await loadFlha();
      } catch (error: any) {
        setErrorMessage(error?.message || "Failed to load FLHA.");
      } finally {
        setLoading(false);
      }
    }

    void init();
  }, [loadFlha]);

  async function onRefresh() {
    setRefreshing(true);
    try {
      await loadFlha();
    } catch (error: any) {
      setErrorMessage(error?.message || "Failed to refresh FLHA.");
    } finally {
      setRefreshing(false);
    }
  }

  function toggleHazardItem(id: string) {
    setCheckedItems((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const hazards = useMemo(() => form?.flha_hazard_items ?? [], [form]);

  const allItemsChecked = useMemo(() => {
    if (!hazards.length) return true;
    return hazards.every((item) => checkedItems[item.id]);
  }, [hazards, checkedItems]);

  async function submitAcknowledgement() {
    if (!employee || !form) return;
    if (!ackName.trim()) {
      Alert.alert("Name required", "Enter your full name before signing.");
      return;
    }

    if (!allItemsChecked) {
      Alert.alert("Review required", "Please review and check each hazard item first.");
      return;
    }

    setSubmittingAck(true);

    try {
      const { error } = await supabase.from("flha_acknowledgements").upsert(
        {
          flha_id: form.id,
          employee_id: employee.id,
          acknowledgment_name: ackName.trim(),
          flha_version_at_ack: form.version,
          acknowledged_at: new Date().toISOString(),
        },
        { onConflict: "flha_id,employee_id" }
      );

      if (error) throw error;

      setAlreadyAcked(true);
      Alert.alert("Acknowledged", "FLHA sign-off saved. You can now clock in.");
    } catch (error: any) {
      Alert.alert("Failed", error?.message || "Could not save acknowledgement.");
    } finally {
      setSubmittingAck(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" />
        <Text style={styles.loadingText}>Loading today&apos;s FLHA...</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <Text style={styles.title}>Field Level Hazard Assessment</Text>

      {jobsite ? (
        <View style={styles.metaCard}>
          <Text style={styles.metaLabel}>Jobsite</Text>
          <Text style={styles.metaValue}>{jobsite.name}</Text>
          <Text style={styles.metaAddress}>{jobsite.address}</Text>
        </View>
      ) : null}

      {errorMessage ? (
        <View style={styles.noticeBox}>
          <Text style={styles.noticeText}>{errorMessage}</Text>
        </View>
      ) : null}

      {!form ? (
        <View style={styles.noticeBox}>
          <Text style={styles.noticeText}>
            No published FLHA found for your assigned jobsite today.
          </Text>
        </View>
      ) : (
        <>
          <View style={styles.formCard}>
            <Text style={styles.formHeader}>Today</Text>
            <Text style={styles.formSubheader}>
              {form.form_date} • Version {form.version}
            </Text>

            {form.work_scope ? (
              <>
                <Text style={styles.sectionLabel}>Work Scope</Text>
                <Text style={styles.sectionText}>{form.work_scope}</Text>
              </>
            ) : null}

            <View style={styles.infoRow}>
              <Text style={styles.infoPill}>
                Weather: {form.weather || "Not set"}
              </Text>
              <Text style={styles.infoPill}>
                Crew: {form.crew_size_estimate ?? "-"}
              </Text>
            </View>
          </View>

          {!!hazards.length && (
            <View style={styles.hazardsCard}>
              <Text style={styles.sectionTitle}>Hazards and Controls</Text>
              <Text style={styles.sectionHint}>
                Check each item after reviewing it.
              </Text>

              {hazards.map((item) => {
                const checked = !!checkedItems[item.id];
                return (
                  <TouchableOpacity
                    key={item.id}
                    style={[styles.hazardRow, checked && styles.hazardRowChecked]}
                    onPress={() => toggleHazardItem(item.id)}
                    activeOpacity={0.8}
                  >
                    <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                      {checked ? <Text style={styles.checkboxMark}>✓</Text> : null}
                    </View>

                    <View style={styles.hazardContent}>
                      <View style={styles.badgeRow}>
                        {item.category ? <Text style={styles.badge}>{item.category}</Text> : null}
                        {item.stop_work_required ? (
                          <Text style={styles.stopBadge}>STOP WORK</Text>
                        ) : null}
                      </View>

                      <Text style={styles.hazardTitle}>{item.hazard_text}</Text>

                      {item.control_text ? (
                        <Text style={styles.hazardDetail}>Control: {item.control_text}</Text>
                      ) : null}

                      {item.ppe_text ? (
                        <Text style={styles.hazardDetail}>PPE: {item.ppe_text}</Text>
                      ) : null}

                      {item.responsible_party ? (
                        <Text style={styles.hazardDetail}>
                          Responsible: {item.responsible_party}
                        </Text>
                      ) : null}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {form.notes ? (
            <View style={styles.notesCard}>
              <Text style={styles.sectionLabel}>Supervisor Notes</Text>
              <Text style={styles.sectionText}>{form.notes}</Text>
            </View>
          ) : null}

          {alreadyAcked ? (
            <View style={styles.successCard}>
              <Text style={styles.successText}>You already acknowledged today&apos;s FLHA.</Text>
            </View>
          ) : (
            <View style={styles.signCard}>
              <Text style={styles.sectionTitle}>Sign-Off</Text>
              <Text style={styles.signHint}>
                Enter your full name and acknowledge after reviewing all hazards.
              </Text>

              <TextInput
                style={styles.input}
                value={ackName}
                onChangeText={setAckName}
                placeholder="Your full name"
              />

              <TouchableOpacity
                style={[styles.signButton, (!allItemsChecked || submittingAck) && styles.signButtonDisabled]}
                onPress={submitAcknowledgement}
                disabled={!allItemsChecked || submittingAck}
              >
                <Text style={styles.signButtonText}>
                  {submittingAck ? "Submitting..." : "I Acknowledge"}
                </Text>
              </TouchableOpacity>

              {!allItemsChecked ? (
                <Text style={styles.validationText}>
                  Review all hazard items before signing.
                </Text>
              ) : null}
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f4f4f4",
  },
  content: {
    padding: 16,
    paddingBottom: 34,
    gap: 12,
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f4f4f4",
    padding: 24,
  },
  loadingText: {
    marginTop: 12,
    color: "#555",
    fontSize: 15,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
    color: "#111",
    marginBottom: 4,
  },
  metaCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e6e6e6",
    borderRadius: 14,
    padding: 14,
  },
  metaLabel: {
    color: "#888",
    fontSize: 12,
    marginBottom: 2,
  },
  metaValue: {
    color: "#111",
    fontSize: 17,
    fontWeight: "700",
  },
  metaAddress: {
    color: "#666",
    fontSize: 13,
    marginTop: 4,
  },
  noticeBox: {
    backgroundColor: "#fff4e5",
    borderColor: "#ffd8a8",
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  noticeText: {
    color: "#8a5a00",
    fontSize: 14,
  },
  formCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e6e6e6",
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },
  formHeader: {
    fontSize: 18,
    fontWeight: "700",
    color: "#111",
  },
  formSubheader: {
    color: "#666",
    fontSize: 13,
    marginBottom: 4,
  },
  sectionLabel: {
    fontSize: 12,
    color: "#8b2020",
    fontWeight: "700",
    textTransform: "uppercase",
  },
  sectionText: {
    color: "#222",
    fontSize: 14,
    lineHeight: 20,
  },
  infoRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  infoPill: {
    backgroundColor: "#f3f3f3",
    color: "#444",
    fontSize: 12,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  hazardsCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e6e6e6",
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#111",
  },
  sectionHint: {
    fontSize: 12,
    color: "#666",
    marginTop: -4,
    marginBottom: 2,
  },
  hazardRow: {
    borderWidth: 1,
    borderColor: "#ececec",
    borderRadius: 12,
    padding: 10,
    flexDirection: "row",
    gap: 10,
    backgroundColor: "#fff",
  },
  hazardRowChecked: {
    backgroundColor: "#edf9f0",
    borderColor: "#ccebd4",
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: "#bbb",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  checkboxChecked: {
    backgroundColor: "#8b2020",
    borderColor: "#8b2020",
  },
  checkboxMark: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 14,
  },
  hazardContent: {
    flex: 1,
    gap: 3,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  badge: {
    backgroundColor: "#8b2020",
    color: "#fff",
    fontSize: 10,
    fontWeight: "700",
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 99,
    overflow: "hidden",
    textTransform: "uppercase",
  },
  stopBadge: {
    backgroundColor: "#ffd24a",
    color: "#5c4300",
    fontSize: 10,
    fontWeight: "700",
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 99,
    overflow: "hidden",
  },
  hazardTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: "#111",
  },
  hazardDetail: {
    fontSize: 12,
    color: "#555",
  },
  notesCard: {
    backgroundColor: "#fff9db",
    borderWidth: 1,
    borderColor: "#ffe58f",
    borderRadius: 14,
    padding: 14,
    gap: 6,
  },
  signCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e6e6e6",
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  signHint: {
    color: "#666",
    fontSize: 13,
  },
  input: {
    borderWidth: 1,
    borderColor: "#d9d9d9",
    backgroundColor: "#fff",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: "#111",
  },
  signButton: {
    backgroundColor: "#8b2020",
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: "center",
  },
  signButtonDisabled: {
    opacity: 0.45,
  },
  signButtonText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 15,
  },
  validationText: {
    color: "#888",
    fontSize: 12,
  },
  successCard: {
    backgroundColor: "#edf9f0",
    borderColor: "#ccebd4",
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  successText: {
    color: "#1e6d35",
    fontSize: 14,
    fontWeight: "600",
  },
});
