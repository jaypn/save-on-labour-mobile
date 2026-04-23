import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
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
import { LogoHeader } from "../../components/LogoHeader";
import { ScreenBackground } from "../../components/ScreenBackground";
import { Card } from "../../components/Card";
import { ThemedText } from "../../components/themed-text";
import { supabase } from "../../lib/supabase";

type UserProfile = {
  role: string | null;
};

type Employee = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  role?: string | null;
  jobsite_id?: string | null;
};

type Jobsite = {
  id: string;
  name: string;
  address: string;
  active?: boolean;
  shift_start_time?: string | null;
  shift_end_time?: string | null;
  flha_required_before_clock_in?: boolean;
};

type WorkerTimeLog = {
  id: string;
  action: "clock_in" | "clock_out";
  created_at: string;
};

type FlhaHazardItem = {
  id?: string;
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
  jobsite_id: string;
  form_date: string;
  version: number;
  status: "draft" | "published" | "superseded";
  created_by_user_id: string | null;
  work_scope: string | null;
  weather: string | null;
  crew_size_estimate: number | null;
  pre_job_check: Record<string, string | null> | null;
  notes: string | null;
  checked_items: string[] | null;
  published_at: string | null;
  flha_hazard_items: FlhaHazardItem[];
};

type PreJobCheck = {
  emergency_meeting_point: string;
  emergency_assembly_area: string;
  waste_containers_status: string;
  closest_fire_extinguisher: string;
  extinguisher_inspected: string;
  general_weather_conditions: string;
  temp_high_low: string;
  ground_conditions: string;
  comments: string;
  time: string;
};

type PrefillSource = {
  form_date: string;
  version: number;
  status: "draft" | "published" | "superseded";
};

type PublishedHistoryItem = {
  id: string;
  jobsite_id: string;
  form_date: string;
  version: number;
  status: "draft" | "published" | "superseded";
  published_at: string | null;
};

const PRESET_CATEGORIES = [
  "PPE",
  "TOOLS",
  "ENVIRONMENTAL",
  "EMERGENCY PREPAREDNESS",
  "ERGONOMICS / LIFTING / HANDLING",
  "HOUSEKEEPING",
  "GENERAL WORKING CONDITIONS",
] as const;

const HAZARD_LIBRARY = [
  {
    hazard: "PPE",
    controls: [
      "Safety glasses",
      "Steel-toe safety boots",
      "High-visibility clothing",
      "Hard hats",
      "Heat-resistant gloves",
      "Anti-vibration gloves",
      "Task-specific PPE (hearing protection, respirators if required)",
    ],
  },
  {
    hazard: "Pinch Points",
    controls: [
      "Keep hands clear of moving parts",
      "Use proper tools instead of hands",
      "Inspect equipment before use",
      "Ensure guards are in place",
      "Maintain safe distance from machinery",
    ],
  },
  {
    hazard: "Ventilation",
    controls: [
      "Ensure adequate airflow in work area",
      "Open doors and windows when possible",
      "Use mechanical ventilation or fans",
      "Monitor for fumes or dust buildup",
    ],
  },
  {
    hazard: "Fire / Flammable Products",
    controls: [
      "Keep flammable materials away from ignition sources",
      "Maintain fire extinguishers on site",
      "Ensure smoke and CO detectors are functional",
      "Store fuels properly",
      "Call 911 in case of fire emergency",
    ],
  },
  {
    hazard: "Flagging / Traffic Control Personnel",
    controls: [
      "Follow traffic control plan",
      "Use trained flaggers only",
      "Maintain communication between workers",
      "Wear high-visibility PPE",
      "Stay alert to moving vehicles",
    ],
  },
  {
    hazard: "Traffic (On Site)",
    controls: [
      "Establish designated traffic routes",
      "Use signage and barriers",
      "Keep pedestrians separated from vehicles",
      "Move unnecessary vehicles out of work zone",
      "Assign spotters where required",
    ],
  },
  {
    hazard: "Site Access",
    controls: [
      "Keep worksite clean and organized",
      "Remove debris and obstructions",
      "Maintain clear entry/exit paths",
      "Restrict unauthorized access",
    ],
  },
  {
    hazard: "Environmental Hazards",
    controls: [
      "Remove or isolate hazards in work area",
      "Protect surrounding environment",
      "Control spills immediately",
      "Follow environmental safety regulations",
    ],
  },
  {
    hazard: "Lighting",
    controls: [
      "Ensure adequate lighting for all tasks",
      "Use portable lighting where needed",
      "Avoid glare and shadows",
      "Utilize natural light when possible",
    ],
  },
  {
    hazard: "Concrete Pump / Boom",
    controls: [
      "Follow traffic control procedures",
      "Review site plan and staging area",
      "Maintain safe distance from boom",
      "Use trained operators only",
      "Communicate clearly with crew",
    ],
  },
  {
    hazard: "Trip / Fall Hazards",
    controls: [
      "Remove tripping hazards",
      "Keep walking paths clear",
      "Wear slip-resistant footwear",
      "Stay alert when walking",
      "Use designated walkways",
    ],
  },
  {
    hazard: "Large Equipment",
    controls: [
      "Maintain safe distance from equipment",
      "Only trained operators allowed",
      "Ensure clear communication with operators",
      "Use spotters where necessary",
      "Follow lockout/tagout procedures if needed",
    ],
  },
  {
    hazard: "Power Lines",
    controls: [
      "Maintain minimum safe distance from power lines",
      "Identify overhead/underground utilities",
      "Use barriers and signage",
      "Call utility company or 911 if required",
      "Keep unauthorized workers away",
    ],
  },
  {
    hazard: "Crane and Bucket Operations",
    controls: [
      "Establish exclusion zones",
      "Use barricades or caution tape",
      "Keep workers out of swing radius",
      "Ensure certified operators",
      "Maintain clear communication",
    ],
  },
  {
    hazard: "Excess Vehicles",
    controls: [
      "Limit number of vehicles on site",
      "Remove unnecessary vehicles",
      "Designate parking/staging areas",
      "Keep emergency access clear",
    ],
  },
  {
    hazard: "Debris / Garbage",
    controls: [
      "Identify and separate waste types",
      "Maintain clean worksite",
      "Dispose of waste properly",
      "Do not place hazardous materials in regular bins",
      "Use proper disposal methods",
    ],
  },
  {
    hazard: "Overhead Hazards",
    controls: [
      "Wear hard hats at all times",
      "Identify falling object risks",
      "Secure tools and materials at height",
      "Use toe boards and guards",
      "Train workers on hazard awareness",
    ],
  },
  {
    hazard: "Falling Materials (Roofing / Siding / Formwork)",
    controls: [
      "Establish drop zones",
      "Restrict access below work areas",
      "Use proper securing methods",
      "Communicate active overhead work",
    ],
  },
  {
    hazard: "Excavation / Trenches",
    controls: [
      "Use proper shoring or sloping",
      "Inspect trench before entry",
      "Keep heavy equipment away from edges",
      "Provide safe access/egress",
      "Monitor for collapse hazards",
    ],
  },
  {
    hazard: "Weather Conditions",
    controls: [
      "Adjust work based on weather (rain, snow, wind)",
      "Use proper clothing for conditions",
      "Stop work in unsafe weather",
      "Maintain traction on surfaces",
    ],
  },
] as const;

function formatHazardControls(controls: readonly string[]) {
  return controls.map((control) => `- ${control}`).join("\n");
}

function getHazardLibraryEntry(hazardText: string) {
  const normalized = hazardText.trim().toLowerCase();
  return HAZARD_LIBRARY.find((item) => item.hazard.toLowerCase() === normalized) || null;
}

function getTodayLocalDate() {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60 * 1000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 10);
}

function fullName(employee: Employee | null) {
  if (!employee) return "";
  return `${employee.first_name ?? ""} ${employee.last_name ?? ""}`.trim();
}

function emptyHazard(order: number): FlhaHazardItem {
  return {
    sort_order: order,
    category: "",
    hazard_text: "",
    control_text: "",
    ppe_text: "",
    responsible_party: "",
    stop_work_required: false,
  };
}

function emptyPreJobCheck(): PreJobCheck {
  return {
    emergency_meeting_point: "",
    emergency_assembly_area: "",
    waste_containers_status: "",
    closest_fire_extinguisher: "",
    extinguisher_inspected: "",
    general_weather_conditions: "",
    temp_high_low: "",
    ground_conditions: "",
    comments: "",
    time: "",
  };
}

function isLeaderRole(role?: string | null) {
  return role === "safety" || role === "manager" || role === "admin";
}

function isSafetyRole(role?: string | null) {
  return role === "safety";
}

function combineTodayAndTime(time: string) {
  const now = new Date();
  const [hh, mm] = time.split(":").map(Number);
  const date = new Date(now);
  date.setHours(hh, mm || 0, 0, 0);
  return date;
}

function formatWindowTime(date: Date) {
  const hh = date.getHours();
  const mm = String(date.getMinutes()).padStart(2, "0");
  const suffix = hh >= 12 ? "PM" : "AM";
  const hour12 = hh % 12 || 12;
  return `${hour12}:${mm} ${suffix}`;
}

function formatDateTime(value: string | null) {
  if (!value) return "Not published";
  return new Date(value).toLocaleString();
}

function getPublishedLabel(value: string | null) {
  if (!value) return "Not published yet";

  const publishedAt = new Date(value);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const publishedDay = new Date(
    publishedAt.getFullYear(),
    publishedAt.getMonth(),
    publishedAt.getDate()
  ).getTime();
  const oneDay = 24 * 60 * 60 * 1000;

  if (publishedDay === today) {
    return `Published today at ${publishedAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
  }

  if (publishedDay === today - oneDay) {
    return `Published yesterday at ${publishedAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
  }

  return `Published ${publishedAt.toLocaleDateString()} at ${publishedAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
}

async function getCurrentEmployee() {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    throw new Error("No logged-in user found.");
  }

  const { data: byUserId } = await supabase
    .from("employees")
    .select("id, first_name, last_name, email, role, jobsite_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (byUserId) return byUserId as Employee;

  if (!user.email) return null;

  const { data: byEmail, error: byEmailError } = await supabase
    .from("employees")
    .select("id, first_name, last_name, email, role, jobsite_id")
    .eq("email", user.email)
    .maybeSingle();

  if (byEmailError) throw byEmailError;
  return (byEmail as Employee | null) || null;
}

export default function FlhaScreen() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);

  const [userId, setUserId] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [leaderMode, setLeaderMode] = useState<"acknowledge" | "editor">("acknowledge");
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [latestTodayLog, setLatestTodayLog] = useState<WorkerTimeLog | null>(null);
  const [jobsites, setJobsites] = useState<Jobsite[]>([]);
  const [jobsite, setJobsite] = useState<Jobsite | null>(null);
  const [selectedJobsite, setSelectedJobsite] = useState("");
  const [selectedDate, setSelectedDate] = useState(getTodayLocalDate());
  const [form, setForm] = useState<FlhaForm | null>(null);
  const [prefillSource, setPrefillSource] = useState<PrefillSource | null>(null);
  const [editingPublished, setEditingPublished] = useState(false);
  const [alreadyAcked, setAlreadyAcked] = useState(false);

  const [ackName, setAckName] = useState("");
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [workScope, setWorkScope] = useState("");
  const [weather, setWeather] = useState("");
  const [crewSize, setCrewSize] = useState("");
  const [notes, setNotes] = useState("");
  const [preJobCheck, setPreJobCheck] = useState<PreJobCheck>(emptyPreJobCheck());
  const [hazards, setHazards] = useState<FlhaHazardItem[]>([emptyHazard(0)]);
  const [publishedHistory, setPublishedHistory] = useState<PublishedHistoryItem[]>([]);
  const [errorMessage, setErrorMessage] = useState("");
  const [infoMessage, setInfoMessage] = useState("");

  const canManageFlha = isLeaderRole(userRole);
  const isClockedIn = latestTodayLog?.action === "clock_in";
  const selectedEditorJobsite = jobsites.find((item) => item.id === selectedJobsite) || jobsite;
  const safetySetupWindow = useMemo(() => {
    if (!selectedEditorJobsite?.shift_start_time) {
      return { allowed: false, reason: "missing_shift" as const, shiftStart: null as Date | null, openAt: null as Date | null };
    }

    const shiftStart = combineTodayAndTime(selectedEditorJobsite.shift_start_time);
    const openAt = new Date(shiftStart.getTime() - 15 * 60 * 1000);
    const now = new Date();

    if (now < openAt) {
      return { allowed: false, reason: "too_early" as const, shiftStart, openAt };
    }

    if (now > shiftStart) {
      return { allowed: false, reason: "after_start" as const, shiftStart, openAt };
    }

    return { allowed: true, reason: "ok" as const, shiftStart, openAt };
  }, [selectedEditorJobsite]);
  const safetyCanOpenEditor = !isSafetyRole(userRole) || (isClockedIn && safetySetupWindow.allowed);
  const canOpenEditorMode = canManageFlha && safetyCanOpenEditor;
  const isEditorMode = canOpenEditorMode && leaderMode === "editor";

  const editorDisabledReason = useMemo(() => {
    if (!canManageFlha) {
      return "Ask an admin to assign the Safety role to enable FLHA setup and publishing.";
    }

    if (!isSafetyRole(userRole)) {
      return null;
    }

    if (!employee?.id) {
      return "This safety user must be linked to an employee record before using Set / Publish.";
    }

    if (!isClockedIn) {
      return "Clock in first to unlock Set / Publish.";
    }

    if (safetySetupWindow.reason === "missing_shift") {
      return "This jobsite needs a shift start time before Safety can set up the FLHA.";
    }

    if (safetySetupWindow.reason === "too_early" && safetySetupWindow.openAt && safetySetupWindow.shiftStart) {
      return `Set / Publish opens at ${formatWindowTime(safetySetupWindow.openAt)} for the ${formatWindowTime(safetySetupWindow.shiftStart)} shift.`;
    }

    if (safetySetupWindow.reason === "after_start" && safetySetupWindow.shiftStart) {
      return `Set / Publish is only available before the ${formatWindowTime(safetySetupWindow.shiftStart)} shift starts.`;
    }

    return null;
  }, [canManageFlha, employee?.id, isClockedIn, safetySetupWindow, userRole]);

async function getLatestTodayLog(employeeId: string) {
  const today = getTodayLocalDate();
  const start = new Date(`${today}T00:00:00`);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);

  const { data, error } = await supabase
    .from("worker_time_logs")
    .select("id, action, created_at")
    .eq("employee_id", employeeId)
    .gte("created_at", start.toISOString())
    .lt("created_at", end.toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return (data as WorkerTimeLog | null) || null;
}

  const hydrateEditorFromForm = useCallback((record: FlhaForm | null) => {
    if (!record) {
      setWorkScope("");
      setWeather("");
      setCrewSize("");
      setNotes("");
      setPreJobCheck(emptyPreJobCheck());
      setHazards([emptyHazard(0)]);
      return;
    }

    setWorkScope(record.work_scope || "");
    setWeather(record.weather || "");
    setCrewSize(record.crew_size_estimate?.toString() || "");
    setNotes(record.notes || "");
    setPreJobCheck({ ...emptyPreJobCheck(), ...(record.pre_job_check || {}) });
    const sortedHazards = [...(record.flha_hazard_items || [])].sort(
      (a, b) => a.sort_order - b.sort_order
    );
    setHazards(sortedHazards.length ? sortedHazards : [emptyHazard(0)]);
  }, []);

  const loadEditorRecord = useCallback(
    async (jobsiteId: string, formDate: string) => {
      const { data, error } = await supabase
        .from("flha_forms")
        .select(
          "id, jobsite_id, form_date, version, status, created_by_user_id, work_scope, weather, crew_size_estimate, pre_job_check, notes, checked_items, published_at, flha_hazard_items(id, sort_order, category, hazard_text, control_text, ppe_text, responsible_party, stop_work_required)"
        )
        .eq("jobsite_id", jobsiteId)
        .eq("form_date", formDate)
        .in("status", ["draft", "published"])
        .order("version", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;

      if (data) {
        const record = data as FlhaForm;
        setForm(record);
        setPrefillSource(null);
        setEditingPublished(false);
        hydrateEditorFromForm(record);
        return;
      }

      setForm(null);
      const { data: previous, error: previousError } = await supabase
        .from("flha_forms")
        .select(
          "id, jobsite_id, form_date, version, status, created_by_user_id, work_scope, weather, crew_size_estimate, pre_job_check, notes, checked_items, published_at, flha_hazard_items(id, sort_order, category, hazard_text, control_text, ppe_text, responsible_party, stop_work_required)"
        )
        .eq("jobsite_id", jobsiteId)
        .lt("form_date", formDate)
        .in("status", ["draft", "published"])
        .order("form_date", { ascending: false })
        .order("version", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (previousError) throw previousError;

      if (previous) {
        const record = previous as FlhaForm;
        setPrefillSource({
          form_date: record.form_date,
          version: record.version,
          status: record.status,
        });
        hydrateEditorFromForm(record);
      } else {
        setPrefillSource(null);
        hydrateEditorFromForm(null);
      }
    },
    [hydrateEditorFromForm]
  );

  const loadWorkerRecord = useCallback(async (worker: Employee) => {
    setCheckedItems({});
    let resolvedJobsiteId: string | null = null;

    // Prefer the employee's directly-assigned jobsite (same as the dashboard clock-in logic).
    // Only fall back to project-based lookup when no direct jobsite is assigned.
    if (worker.jobsite_id) {
      resolvedJobsiteId = worker.jobsite_id;
    } else {
      const { data: assignment } = await supabase
        .from("employee_projects")
        .select("project_id")
        .eq("employee_id", worker.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (assignment?.project_id) {
        const { data: project } = await supabase
          .from("projects")
          .select("jobsite_id")
          .eq("id", assignment.project_id)
          .maybeSingle();

        if (project?.jobsite_id) {
          resolvedJobsiteId = project.jobsite_id;
        }
      }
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
    // Also compute UTC date — if admin published using UTC clock (old behaviour) the
    // form_date in the DB will be the UTC date which may differ from local date at night.
    const utcToday = new Date().toISOString().slice(0, 10);
    // Build the list of dates to search: local date first, then UTC date if different.
    const datesToTry = utcToday !== today ? [today, utcToday] : [today];

    const FLHA_SELECT =
      "id, jobsite_id, form_date, version, status, created_by_user_id, work_scope, weather, crew_size_estimate, pre_job_check, notes, checked_items, published_at, flha_hazard_items(id, sort_order, category, hazard_text, control_text, ppe_text, responsible_party, stop_work_required)";

    let todaysForm: FlhaForm | null = null;
    let formError: unknown = null;

    for (const dateToTry of datesToTry) {
      const { data, error } = await supabase
        .from("flha_forms")
        .select(FLHA_SELECT)
        .eq("jobsite_id", site.id)
        .eq("form_date", dateToTry)
        .eq("status", "published")
        .maybeSingle();

      if (error) { formError = error; break; }
      if (data) { todaysForm = data as FlhaForm; break; }
    }

    if (formError || !todaysForm) {
      setForm(null);
      setAlreadyAcked(false);
      setErrorMessage(
        `No published FLHA for "${(site as Jobsite).name}" on ${today}. ` +
        `Ask your safety lead to publish the FLHA for today on that jobsite.`
      );
      return;
    }
    setErrorMessage("");

    const record = todaysForm as FlhaForm;
    record.flha_hazard_items = [...(record.flha_hazard_items || [])].sort(
      (a, b) => a.sort_order - b.sort_order
    );
    setForm(record);

    const { data: existingAck } = await supabase
      .from("flha_acknowledgements")
      .select("id")
      .eq("flha_id", record.id)
      .eq("employee_id", worker.id)
      .maybeSingle();

    setAlreadyAcked(Boolean(existingAck));
  }, []);

  const loadPublishedHistory = useCallback(async (jobsiteId: string) => {
    const { data, error } = await supabase
      .from("flha_forms")
      .select("id, jobsite_id, form_date, version, status, published_at")
      .eq("jobsite_id", jobsiteId)
      .eq("status", "published")
      .order("form_date", { ascending: false })
      .order("version", { ascending: false })
      .limit(20);

    if (error) {
      throw error;
    }

    setPublishedHistory((data || []) as PublishedHistoryItem[]);
  }, []);

  const loadData = useCallback(async () => {
    setErrorMessage("");
    setInfoMessage("");

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      throw new Error("No logged-in user found.");
    }

    setUserId(user.id);

    const [{ data: profile }, worker] = await Promise.all([
      supabase.from("user_profiles").select("role").eq("id", user.id).maybeSingle(),
      getCurrentEmployee(),
    ]);

    const role = (profile as UserProfile | null)?.role || worker?.role || "worker";
    setUserRole(role);
    setEmployee(worker);
    setAckName((prev) => prev || fullName(worker));

    if (worker?.id) {
      const log = await getLatestTodayLog(worker.id);
      setLatestTodayLog(log);
    } else {
      setLatestTodayLog(null);
    }

    if (isLeaderRole(role) && leaderMode === "editor") {
      const { data: siteRows, error: siteError } = await supabase
        .from("jobsites")
        .select("id, name, address, active, shift_start_time, shift_end_time, flha_required_before_clock_in")
        .eq("active", true)
        .order("name");

      if (siteError) throw siteError;

      const nextJobsites = (siteRows || []) as Jobsite[];
      setJobsites(nextJobsites);

      const nextSelectedJobsite =
        selectedJobsite || worker?.jobsite_id || nextJobsites[0]?.id || "";

      setSelectedJobsite(nextSelectedJobsite);
      const matchedSite = nextJobsites.find((item) => item.id === nextSelectedJobsite) || null;
      setJobsite(matchedSite);

      if (nextSelectedJobsite) {
        await loadEditorRecord(nextSelectedJobsite, selectedDate);
        await loadPublishedHistory(nextSelectedJobsite);
      } else {
        setForm(null);
        setPrefillSource(null);
        setPublishedHistory([]);
        hydrateEditorFromForm(null);
      }
      return;
    }

    if (!worker) {
      if (isLeaderRole(role)) {
        const { data: siteRows, error: siteError } = await supabase
          .from("jobsites")
            .select("id, name, address, active, shift_start_time, shift_end_time, flha_required_before_clock_in")
          .eq("active", true)
          .order("name");

        if (siteError) throw siteError;

        const nextJobsites = (siteRows || []) as Jobsite[];
        setJobsites(nextJobsites);

        const nextSelectedJobsite = selectedJobsite || nextJobsites[0]?.id || "";
        setSelectedJobsite(nextSelectedJobsite);
        const matchedSite = nextJobsites.find((item) => item.id === nextSelectedJobsite) || null;
        setJobsite(matchedSite);

        if (nextSelectedJobsite) {
          await loadEditorRecord(nextSelectedJobsite, selectedDate);
          await loadPublishedHistory(nextSelectedJobsite);
        }
        return;
      }

      throw new Error("No employee profile found.");
    }

    await loadWorkerRecord(worker);
  }, [hydrateEditorFromForm, leaderMode, loadEditorRecord, loadPublishedHistory, loadWorkerRecord, selectedDate, selectedJobsite]);

  useFocusEffect(
    useCallback(() => {
      let active = true;

      async function init() {
        setLoading(true);
        try {
          if (active) {
            await loadData();
          }
        } catch (error: any) {
          if (active) {
            setErrorMessage(error?.message || "Failed to load FLHA.");
          }
        } finally {
          if (active) {
            setLoading(false);
          }
        }
      }

      void init();

      return () => {
        active = false;
      };
    }, [loadData])
  );

  const reloadEditor = useCallback(async () => {
    if (!selectedJobsite) return;
    const matchedSite = jobsites.find((item) => item.id === selectedJobsite) || null;
    setJobsite(matchedSite);
    await loadEditorRecord(selectedJobsite, selectedDate);
    await loadPublishedHistory(selectedJobsite);
  }, [jobsites, loadEditorRecord, loadPublishedHistory, selectedDate, selectedJobsite]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadData();
    } catch (error: any) {
      setErrorMessage(error?.message || "Failed to refresh FLHA.");
    } finally {
      setRefreshing(false);
    }
  }, [loadData]);

  const workerHazards = useMemo(() => form?.flha_hazard_items ?? [], [form]);

  const allItemsChecked = useMemo(() => {
    if (!workerHazards.length) return true;
    return workerHazards.every((item) => !!item.id && checkedItems[item.id]);
  }, [checkedItems, workerHazards]);

  const isPublished = form?.status === "published";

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

    setBusy(true);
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
      setBusy(false);
    }
  }

  function updatePreJobCheck(field: keyof PreJobCheck, value: string) {
    setPreJobCheck((prev) => ({ ...prev, [field]: value }));
  }

  function updateHazard(index: number, field: keyof FlhaHazardItem, value: string | boolean) {
    setHazards((prev) =>
      prev.map((hazard, currentIndex) =>
        currentIndex === index
          ? field === "hazard_text" && typeof value === "string"
            ? {
                ...hazard,
                hazard_text: value,
                control_text: getHazardLibraryEntry(value)
                  ? formatHazardControls(getHazardLibraryEntry(value)!.controls)
                  : hazard.control_text,
              }
            : { ...hazard, [field]: value }
          : hazard
      )
    );
  }

  function applyHazardSelection(index: number, hazardText: string) {
    const matched = getHazardLibraryEntry(hazardText);
    if (!matched) return;

    setHazards((prev) =>
      prev.map((hazard, currentIndex) =>
        currentIndex === index
          ? {
              ...hazard,
              hazard_text: matched.hazard,
              control_text: formatHazardControls(matched.controls),
            }
          : hazard
      )
    );
  }

  function addHazard() {
    setHazards((prev) => [...prev, emptyHazard(prev.length)]);
  }

  function removeHazard(index: number) {
    setHazards((prev) =>
      prev
        .filter((_, currentIndex) => currentIndex !== index)
        .map((hazard, currentIndex) => ({ ...hazard, sort_order: currentIndex }))
    );
  }

  function startEditingPublished() {
    if (!form || form.status !== "published") return;
    setEditingPublished(true);
    setInfoMessage("Editing published FLHA will create a new draft version for this date.");
  }

  async function persistHazards(flhaId: string) {
    const { error: deleteError } = await supabase
      .from("flha_hazard_items")
      .delete()
      .eq("flha_id", flhaId);

    if (deleteError) throw deleteError;

    const payload = hazards
      .filter((item) => item.hazard_text.trim() !== "")
      .map((item, index) => ({
        flha_id: flhaId,
        sort_order: index,
        category: item.category?.trim() || null,
        hazard_text: item.hazard_text.trim(),
        control_text: item.control_text?.trim() || null,
        ppe_text: item.ppe_text?.trim() || null,
        responsible_party: item.responsible_party?.trim() || null,
        stop_work_required: Boolean(item.stop_work_required),
      }));

    if (!payload.length) {
      throw new Error("Add at least one hazard before saving.");
    }

    const { error: insertError } = await supabase.from("flha_hazard_items").insert(payload);
    if (insertError) throw insertError;
  }

  async function saveDraft() {
    if (!selectedJobsite) {
      setErrorMessage("Select a jobsite first.");
      return null;
    }

    if (!userId) {
      setErrorMessage("Missing user context.");
      return null;
    }

    setBusy(true);
    setErrorMessage("");
    setInfoMessage("");

    try {
      const payload = {
        jobsite_id: selectedJobsite,
        form_date: selectedDate,
        created_by_user_id: userId,
        work_scope: workScope.trim() || null,
        weather: weather.trim() || null,
        crew_size_estimate: crewSize.trim() ? parseInt(crewSize, 10) : null,
        pre_job_check: preJobCheck,
        notes: notes.trim() || null,
        checked_items: [],
      };

      let flhaId = form?.id || null;

      if (!form) {
        const { data, error } = await supabase
          .from("flha_forms")
          .insert({ ...payload, version: 1, status: "draft" })
          .select("id")
          .single();

        if (error) throw error;
        flhaId = data.id;
      } else if (form.status === "draft" && !editingPublished) {
        const { error } = await supabase.from("flha_forms").update(payload).eq("id", form.id);
        if (error) throw error;
        flhaId = form.id;
      } else {
        const nextVersion = form.version + 1;
        const { data, error } = await supabase
          .from("flha_forms")
          .insert({ ...payload, version: nextVersion, status: "draft" })
          .select("id")
          .single();

        if (error) throw error;
        flhaId = data.id;
        setEditingPublished(false);
      }

      if (!flhaId) {
        throw new Error("Failed to save FLHA draft.");
      }

      await persistHazards(flhaId);
      setInfoMessage("Draft saved.");
      await reloadEditor();
      return flhaId;
    } catch (error: any) {
      setErrorMessage(error?.message || "Failed to save draft.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function publishFlha() {
    setBusy(true);
    setErrorMessage("");
    setInfoMessage("");

    try {
      let flhaId = form?.id || null;
      const currentlyPublishedId = form?.status === "published" ? form.id : null;

      if (!flhaId || form?.status === "published" || editingPublished) {
        flhaId = await saveDraft();
      }

      if (!flhaId) {
        return;
      }

      if (currentlyPublishedId && currentlyPublishedId !== flhaId) {
        const { error: supersedeError } = await supabase
          .from("flha_forms")
          .update({ status: "superseded", superseded_by_flha_id: flhaId })
          .eq("id", currentlyPublishedId);

        if (supersedeError) throw supersedeError;
      }

      const { error: publishError } = await supabase
        .from("flha_forms")
        .update({ status: "published", published_at: new Date().toISOString() })
        .eq("id", flhaId);

      if (publishError) throw publishError;

      setInfoMessage("FLHA published. Workers can now acknowledge.");
      setEditingPublished(false);
      await reloadEditor();
    } catch (error: any) {
      setErrorMessage(error?.message || "Failed to publish FLHA.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" />
        <ThemedText style={styles.loadingText}>Loading FLHA...</ThemedText>
      </View>
    );
  }

  return (
    <ScreenBackground>
    <ScrollView
      style={[styles.container, { backgroundColor: 'transparent' }]}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <LogoHeader />
      <Card style={styles.headerCard}>
        <ThemedText type="title" style={styles.title}>Field Level Hazard Assessment</ThemedText>
      </Card>

      <Card style={styles.modeSwitcherCard}>
        <ThemedText type="subtitle" style={styles.sectionTitle}>FLHA Mode</ThemedText>
        <View style={styles.modeSwitcherRow}>
          <TouchableOpacity
            style={[
              styles.modeButton,
              leaderMode === "acknowledge" && styles.modeButtonActive,
            ]}
            onPress={() => setLeaderMode("acknowledge")}
          >
            <ThemedText
              style={[
                styles.modeButtonText,
                leaderMode === "acknowledge" && styles.modeButtonTextActive,
              ]}
            >
              Acknowledge
            </ThemedText>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.modeButton,
              leaderMode === "editor" && styles.modeButtonActive,
              !canOpenEditorMode && styles.modeButtonDisabled,
            ]}
            onPress={() => {
              if (!canOpenEditorMode) {
                Alert.alert(
                  "Set / Publish unavailable",
                  editorDisabledReason || "Set / Publish is not available right now."
                );
                return;
              }

              setLeaderMode("editor");
            }}
          >
            <ThemedText
              style={[
                styles.modeButtonText,
                leaderMode === "editor" && styles.modeButtonTextActive,
                !canOpenEditorMode && styles.modeButtonTextDisabled,
              ]}
            >
              Set / Publish
            </ThemedText>
          </TouchableOpacity>
        </View>
        <ThemedText style={styles.sectionHint}>
          {canManageFlha
            ? editorDisabledReason || "Use acknowledge for your normal worker sign-off. Use set / publish only when you need to prepare the FLHA on site."
            : "Set / publish is locked until an admin assigns the Safety role."}
        </ThemedText>
      </Card>

      {isEditorMode ? (
        <>
          <View style={styles.metaCard}>
            <Text style={styles.metaLabel}>Safety Mode</Text>
            <Text style={styles.metaValue}>Create, edit and publish FLHAs from mobile.</Text>
            {!!prefillSource && (
              <Text style={styles.metaAddress}>
                Prefilled from {prefillSource.form_date} version {prefillSource.version}.
              </Text>
            )}
          </View>

          {!!errorMessage && (
            <View style={styles.noticeBox}>
              <Text style={styles.noticeText}>{errorMessage}</Text>
            </View>
          )}

          {!!infoMessage && (
            <View style={styles.successCard}>
              <Text style={styles.successText}>{infoMessage}</Text>
            </View>
          )}

          <View style={styles.formCard}>
            <Text style={styles.sectionTitle}>Jobsite</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.jobsiteScroller}>
              {jobsites.map((site) => {
                const selected = site.id === selectedJobsite;
                return (
                  <TouchableOpacity
                    key={site.id}
                    style={[styles.jobsiteChip, selected && styles.jobsiteChipSelected]}
                    onPress={async () => {
                      setSelectedJobsite(site.id);
                      setJobsite(site);
                      setForm(null);
                      setPrefillSource(null);
                      await loadEditorRecord(site.id, selectedDate);
                      await loadPublishedHistory(site.id);
                    }}
                  >
                    <Text style={[styles.jobsiteChipText, selected && styles.jobsiteChipTextSelected]}>
                      {site.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={styles.sectionLabel}>Date</Text>
            <TextInput
              style={styles.input}
              value={selectedDate}
              onChangeText={setSelectedDate}
              placeholder="YYYY-MM-DD"
              autoCapitalize="none"
              onEndEditing={() => {
                if (selectedJobsite) {
                  void loadEditorRecord(selectedJobsite, selectedDate);
                }
              }}
            />
          </View>

          <View style={styles.formCard}>
            <Text style={styles.sectionTitle}>Overview</Text>
            <TextInput
              style={styles.input}
              value={workScope}
              onChangeText={setWorkScope}
              placeholder="Work scope"
            />
            <TextInput
              style={styles.input}
              value={weather}
              onChangeText={setWeather}
              placeholder="Weather"
            />
            <TextInput
              style={styles.input}
              value={crewSize}
              onChangeText={setCrewSize}
              placeholder="Crew size"
              keyboardType="number-pad"
            />
            <TextInput
              style={[styles.input, styles.multilineInput]}
              value={notes}
              onChangeText={setNotes}
              placeholder="Notes"
              multiline
            />
          </View>

          <View style={styles.formCard}>
            <Text style={styles.sectionTitle}>Pre-Job Check</Text>
            <TextInput
              style={styles.input}
              value={preJobCheck.emergency_meeting_point}
              onChangeText={(value) => updatePreJobCheck("emergency_meeting_point", value)}
              placeholder="Emergency meeting point"
            />
            <TextInput
              style={styles.input}
              value={preJobCheck.emergency_assembly_area}
              onChangeText={(value) => updatePreJobCheck("emergency_assembly_area", value)}
              placeholder="Emergency assembly area"
            />
            <TextInput
              style={styles.input}
              value={preJobCheck.waste_containers_status}
              onChangeText={(value) => updatePreJobCheck("waste_containers_status", value)}
              placeholder="Waste containers status"
            />
            <TextInput
              style={styles.input}
              value={preJobCheck.closest_fire_extinguisher}
              onChangeText={(value) => updatePreJobCheck("closest_fire_extinguisher", value)}
              placeholder="Closest fire extinguisher"
            />
            <TextInput
              style={styles.input}
              value={preJobCheck.extinguisher_inspected}
              onChangeText={(value) => updatePreJobCheck("extinguisher_inspected", value)}
              placeholder="Extinguisher inspected"
            />
            <TextInput
              style={styles.input}
              value={preJobCheck.general_weather_conditions}
              onChangeText={(value) => updatePreJobCheck("general_weather_conditions", value)}
              placeholder="General weather conditions"
            />
            <TextInput
              style={styles.input}
              value={preJobCheck.temp_high_low}
              onChangeText={(value) => updatePreJobCheck("temp_high_low", value)}
              placeholder="Temperature high / low"
            />
            <TextInput
              style={styles.input}
              value={preJobCheck.ground_conditions}
              onChangeText={(value) => updatePreJobCheck("ground_conditions", value)}
              placeholder="Ground conditions"
            />
            <TextInput
              style={styles.input}
              value={preJobCheck.time}
              onChangeText={(value) => updatePreJobCheck("time", value)}
              placeholder="Time"
            />
            <TextInput
              style={[styles.input, styles.multilineInput]}
              value={preJobCheck.comments}
              onChangeText={(value) => updatePreJobCheck("comments", value)}
              placeholder="Comments"
              multiline
            />
          </View>

          <View style={styles.hazardsCard}>
            <Text style={styles.sectionTitle}>Hazards and Controls</Text>
            {hazards.map((item, index) => (
              <View key={`${item.id || "new"}-${index}`} style={styles.editorHazardCard}>
                <Text style={styles.sectionLabel}>Category</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.jobsiteScroller}>
                  {PRESET_CATEGORIES.map((category) => {
                    const selected = item.category === category;
                    return (
                      <TouchableOpacity
                        key={category}
                        style={[styles.jobsiteChip, selected && styles.jobsiteChipSelected]}
                        onPress={() => updateHazard(index, "category", category)}
                      >
                        <Text style={[styles.jobsiteChipText, selected && styles.jobsiteChipTextSelected]}>
                          {category}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
                <Text style={styles.sectionLabel}>Hazard Library</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.jobsiteScroller}>
                  {HAZARD_LIBRARY.map((hazardItem) => {
                    const selected = item.hazard_text === hazardItem.hazard;
                    return (
                      <TouchableOpacity
                        key={hazardItem.hazard}
                        style={[styles.jobsiteChip, selected && styles.jobsiteChipSelected]}
                        onPress={() => applyHazardSelection(index, hazardItem.hazard)}
                      >
                        <Text style={[styles.jobsiteChipText, selected && styles.jobsiteChipTextSelected]}>
                          {hazardItem.hazard}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
                <TextInput
                  style={styles.input}
                  value={item.hazard_text}
                  onChangeText={(value) => updateHazard(index, "hazard_text", value)}
                  placeholder="Hazard"
                />
                <TextInput
                  style={[styles.input, styles.multilineInput]}
                  value={item.control_text || ""}
                  onChangeText={(value) => updateHazard(index, "control_text", value)}
                  placeholder="Control"
                  multiline
                />
                <TextInput
                  style={styles.input}
                  value={item.ppe_text || ""}
                  onChangeText={(value) => updateHazard(index, "ppe_text", value)}
                  placeholder="PPE"
                />
                <TextInput
                  style={styles.input}
                  value={item.responsible_party || ""}
                  onChangeText={(value) => updateHazard(index, "responsible_party", value)}
                  placeholder="Responsible party"
                />
                <TouchableOpacity
                  style={[styles.toggleButton, item.stop_work_required && styles.toggleButtonSelected]}
                  onPress={() => updateHazard(index, "stop_work_required", !item.stop_work_required)}
                >
                  <Text
                    style={[
                      styles.toggleButtonText,
                      item.stop_work_required && styles.toggleButtonTextSelected,
                    ]}
                  >
                    {item.stop_work_required ? "Stop work required" : "Mark as stop work"}
                  </Text>
                </TouchableOpacity>
                {hazards.length > 1 && (
                  <TouchableOpacity style={styles.removeButton} onPress={() => removeHazard(index)}>
                    <Text style={styles.removeButtonText}>Remove Hazard</Text>
                  </TouchableOpacity>
                )}
              </View>
            ))}

            <TouchableOpacity style={styles.secondaryButton} onPress={addHazard}>
              <Text style={styles.secondaryButtonText}>Add Hazard</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.buttonRowWrap}>
            {isPublished && !editingPublished ? (
              <TouchableOpacity
                style={[styles.secondaryButton, busy && styles.buttonDisabled]}
                onPress={startEditingPublished}
                disabled={busy}
              >
                <Text style={styles.secondaryButtonText}>Edit Published</Text>
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity
              style={[styles.secondaryButton, busy && styles.buttonDisabled]}
              onPress={() => void saveDraft()}
              disabled={busy || !selectedJobsite}
            >
              <Text style={styles.secondaryButtonText}>{busy ? "Saving..." : "Save Draft"}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.signButton, busy && styles.signButtonDisabled]}
              onPress={() => void publishFlha()}
              disabled={busy || !selectedJobsite}
            >
              <Text style={styles.signButtonText}>{busy ? "Working..." : "Publish FLHA"}</Text>
            </TouchableOpacity>
          </View>

          {!!selectedJobsite && (
            <View style={styles.historyCard}>
              <Text style={styles.sectionTitle}>Published History</Text>
              <Text style={styles.sectionHint}>
                Reopen a published FLHA for {jobsite?.name || "this jobsite"} on your phone.
              </Text>

              {publishedHistory.length === 0 ? (
                <Text style={styles.sectionText}>No published FLHAs found for this jobsite.</Text>
              ) : (
                publishedHistory.map((item) => {
                  const isCurrent = item.id === form?.id;
                  return (
                    <TouchableOpacity
                      key={item.id}
                      style={[styles.historyItem, isCurrent && styles.historyItemActive]}
                      onPress={async () => {
                        setSelectedDate(item.form_date);
                        setEditingPublished(false);
                        setInfoMessage("");
                        setErrorMessage("");
                        await loadEditorRecord(item.jobsite_id, item.form_date);
                      }}
                    >
                      <View style={styles.historyHeader}>
                        <Text style={styles.historyTitle}>
                          {item.form_date} • Version {item.version}
                        </Text>
                        {isCurrent ? <Text style={styles.historyBadge}>Open</Text> : null}
                      </View>
                      <Text style={styles.historyJobsite}>{jobsite?.name || "Selected jobsite"}</Text>
                      <Text style={styles.historyMeta}>{getPublishedLabel(item.published_at)}</Text>
                    </TouchableOpacity>
                  );
                })
              )}
            </View>
          )}
        </>
      ) : (
        <>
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
          ) : !form ? (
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
                  <Text style={styles.infoPill}>Weather: {form.weather || "Not set"}</Text>
                  <Text style={styles.infoPill}>Crew: {form.crew_size_estimate ?? "-"}</Text>
                </View>
              </View>

              {!!workerHazards.length && (
                <View style={styles.hazardsCard}>
                  <Text style={styles.sectionTitle}>Hazards and Controls</Text>
                  <Text style={styles.sectionHint}>Check each item after reviewing it.</Text>

                  {workerHazards.map((item) => {
                    const itemId = item.id || `${item.sort_order}`;
                    const checked = !!checkedItems[itemId];
                    return (
                      <TouchableOpacity
                        key={itemId}
                        style={[styles.hazardRow, checked && styles.hazardRowChecked]}
                        onPress={() => setCheckedItems((prev) => ({ ...prev, [itemId]: !prev[itemId] }))}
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
                    style={[styles.signButton, (!allItemsChecked || busy) && styles.signButtonDisabled]}
                    onPress={submitAcknowledgement}
                    disabled={!allItemsChecked || busy}
                  >
                    <Text style={styles.signButtonText}>{busy ? "Submitting..." : "I Acknowledge"}</Text>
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
        </>
      )}
    </ScrollView>
    </ScreenBackground>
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
  modeSwitcherCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e6e6e6",
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  modeSwitcherRow: {
    flexDirection: "row",
    gap: 10,
  },
  modeButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    backgroundColor: "#fff",
  },
  modeButtonActive: {
    backgroundColor: "#111827",
    borderColor: "#111827",
  },
  modeButtonDisabled: {
    backgroundColor: "#f3f4f6",
    borderColor: "#e5e7eb",
  },
  modeButtonText: {
    color: "#111827",
    fontWeight: "700",
    fontSize: 14,
  },
  modeButtonTextActive: {
    color: "#fff",
  },
  modeButtonTextDisabled: {
    color: "#9ca3af",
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
    gap: 10,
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
    fontSize: 14,
    color: "#333",
    lineHeight: 20,
  },
  infoRow: {
    flexDirection: "row",
    gap: 8,
    flexWrap: "wrap",
  },
  infoPill: {
    backgroundColor: "#f3f4f6",
    color: "#374151",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    fontSize: 12,
    overflow: "hidden",
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#111",
  },
  sectionHint: {
    color: "#666",
    fontSize: 13,
    marginBottom: 6,
  },
  hazardsCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e6e6e6",
    borderRadius: 14,
    padding: 14,
    gap: 12,
  },
  hazardRow: {
    flexDirection: "row",
    gap: 12,
    borderWidth: 1,
    borderColor: "#ececec",
    borderRadius: 12,
    padding: 12,
    backgroundColor: "#fff",
  },
  hazardRowChecked: {
    borderColor: "#22c55e",
    backgroundColor: "#f0fdf4",
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: "#bbb",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  checkboxChecked: {
    backgroundColor: "#15803d",
    borderColor: "#15803d",
  },
  checkboxMark: {
    color: "#fff",
    fontWeight: "700",
  },
  hazardContent: {
    flex: 1,
    gap: 6,
  },
  badgeRow: {
    flexDirection: "row",
    gap: 8,
    flexWrap: "wrap",
  },
  badge: {
    backgroundColor: "#fee2e2",
    color: "#991b1b",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    fontSize: 11,
    fontWeight: "700",
    overflow: "hidden",
  },
  stopBadge: {
    backgroundColor: "#111827",
    color: "#fff",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    fontSize: 11,
    fontWeight: "700",
    overflow: "hidden",
  },
  hazardTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#111",
  },
  hazardDetail: {
    fontSize: 13,
    color: "#444",
    lineHeight: 18,
  },
  notesCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e6e6e6",
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },
  successCard: {
    backgroundColor: "#ecfdf3",
    borderColor: "#86efac",
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  successText: {
    color: "#166534",
    fontSize: 14,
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
    color: "#555",
    fontSize: 13,
    lineHeight: 18,
  },
  input: {
    borderWidth: 1,
    borderColor: "#d7d7d7",
    backgroundColor: "#fff",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: "#111",
  },
  multilineInput: {
    minHeight: 92,
    textAlignVertical: "top",
  },
  signButton: {
    backgroundColor: "#b91c1c",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  signButtonDisabled: {
    opacity: 0.55,
  },
  signButtonText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 15,
  },
  validationText: {
    color: "#8a5a00",
    fontSize: 12,
  },
  jobsiteScroller: {
    marginTop: 4,
  },
  jobsiteChip: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    backgroundColor: "#fff",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 8,
  },
  jobsiteChipSelected: {
    backgroundColor: "#111827",
    borderColor: "#111827",
  },
  jobsiteChipText: {
    color: "#374151",
    fontSize: 13,
    fontWeight: "600",
  },
  jobsiteChipTextSelected: {
    color: "#fff",
  },
  editorHazardCard: {
    borderWidth: 1,
    borderColor: "#ececec",
    borderRadius: 12,
    padding: 12,
    gap: 10,
  },
  historyCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e6e6e6",
    borderRadius: 14,
    padding: 14,
    gap: 10,
  },
  historyItem: {
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  historyItemActive: {
    borderColor: "#111827",
    backgroundColor: "#f9fafb",
  },
  historyHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  historyTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
    flex: 1,
  },
  historyMeta: {
    fontSize: 12,
    color: "#6b7280",
  },
  historyJobsite: {
    fontSize: 12,
    color: "#374151",
    fontWeight: "600",
  },
  historyBadge: {
    backgroundColor: "#111827",
    color: "#fff",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    fontSize: 11,
    fontWeight: "700",
    overflow: "hidden",
  },
  toggleButton: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: "center",
  },
  toggleButtonSelected: {
    backgroundColor: "#111827",
    borderColor: "#111827",
  },
  toggleButtonText: {
    color: "#374151",
    fontWeight: "600",
  },
  toggleButtonTextSelected: {
    color: "#fff",
  },
  removeButton: {
    alignItems: "center",
    paddingVertical: 8,
  },
  removeButtonText: {
    color: "#b91c1c",
    fontWeight: "700",
  },
  secondaryButton: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: "center",
  },
  secondaryButtonText: {
    color: "#111827",
    fontWeight: "700",
    fontSize: 14,
  },
  buttonRowWrap: {
    gap: 10,
  },
  buttonDisabled: {
    opacity: 0.55,
  },
});