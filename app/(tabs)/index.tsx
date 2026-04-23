import * as Clipboard from "expo-clipboard";
import { router, useFocusEffect } from "expo-router";
import * as Location from "expo-location";
import { getDistance } from "geolib";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
    Alert,
    Linking,
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { Card } from "../../components/Card";
import { ThemedText } from "../../components/themed-text";
import { LogoHeader } from "../../components/LogoHeader";
import { ScreenBackground } from "../../components/ScreenBackground";
import { supabase } from "../../lib/supabase";

type WorkerLog = {
id?: string;
action: string;
created_at: string;
payroll_period_id?: string | null;
created_by_role?: string | null;
notes?: string | null;
};

type Employee = {
id: string;
first_name: string | null;
last_name: string | null;
email: string;
role: string | null;
hourly_rate: number | null;
status: string | null;
jobsite_id?: string | null;
app_access_enabled?: boolean;
};

type PayrollPeriod = {
id: string;
start_date: string;
end_date: string;
pay_date: string;
status: string;
};

type Jobsite = {
id: string;
name: string;
address: string;
latitude: number | null;
longitude: number | null;
radius_meters: number | null;
shift_start_time: string | null;
shift_end_time: string | null;
flha_required_before_clock_in?: boolean | null;
active: boolean;
};

type SafetyAcknowledgement = {
id: string;
employee_id: string;
jobsite_id: string;
shift_date: string;
ppe_checked: boolean;
tools_checked: boolean;
area_safe_checked: boolean;
hazards_understood_checked: boolean;
site_rules_checked: boolean;
reporting_checked: boolean;
agreed: boolean;
created_at: string;
};

type SafetyFormState = {
ppe_checked: boolean;
tools_checked: boolean;
area_safe_checked: boolean;
hazards_understood_checked: boolean;
site_rules_checked: boolean;
reporting_checked: boolean;
agreed: boolean;
};

type EmployeeDocumentRequest = {
id: string;
document_type: "drivers_license" | "construction_ticket";
status: "requested" | "submitted" | "approved" | "rejected";
request_note: string | null;
requested_at: string;
submitted_at: string | null;
reviewed_at: string | null;
submit_note: string | null;
};

function getSemiMonthlyPeriod(date = new Date()) {
const year = date.getFullYear();
const month = date.getMonth();
const day = date.getDate();

if (day <= 14) {
return {
start_date: new Date(year, month, 1).toISOString().slice(0, 10),
end_date: new Date(year, month, 14).toISOString().slice(0, 10),
pay_date: new Date(year, month, 15).toISOString().slice(0, 10),
};
}

const lastDay = new Date(year, month + 1, 0).getDate();

return {
start_date: new Date(year, month, 15).toISOString().slice(0, 10),
end_date: new Date(year, month, lastDay).toISOString().slice(0, 10),
pay_date: new Date(year, month + 1, 1).toISOString().slice(0, 10),
};
}

function formatTimeLabel(time: string | null) {
if (!time) return "Not set";
const [hourStr, minuteStr] = time.split(":");
const hour = Number(hourStr);
const minute = minuteStr || "00";
const suffix = hour >= 12 ? "PM" : "AM";
const hour12 = hour % 12 || 12;
return `${hour12}:${minute} ${suffix}`;
}

function formatDateLabel(dateString: string) {
const d = new Date(`${dateString}T00:00:00`);
return d.toLocaleDateString();
}

function formatDateTimeShort(iso: string | null) {
if (!iso) return "-";
return new Date(iso).toLocaleString();
}

function documentTypeLabel(type: "drivers_license" | "construction_ticket") {
return type === "drivers_license" ? "Driver's Licence" : "Construction Ticket";
}

function getTodayLocalDate() {
const now = new Date();
const offsetMs = now.getTimezoneOffset() * 60 * 1000;
return new Date(now.getTime() - offsetMs).toISOString().slice(0, 10);
}

function getTodayUtcRange() {
const today = getTodayLocalDate();
const start = new Date(`${today}T00:00:00`);
const end = new Date(start);
end.setDate(end.getDate() + 1);
return { startIso: start.toISOString(), endIso: end.toISOString() };
}

function getLocalDateFromIso(iso: string | null | undefined) {
if (!iso) return null;
const d = new Date(iso);
const offsetMs = d.getTimezoneOffset() * 60 * 1000;
return new Date(d.getTime() - offsetMs).toISOString().slice(0, 10);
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

export default function DashboardScreen() {
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [jobsite, setJobsite] = useState<Jobsite | null>(null);
  const [logs, setLogs] = useState<WorkerLog[]>([]);
  const [status, setStatus] = useState("Ready to clock in");
  const [loading, setLoading] = useState(true);
  const [currentPeriod, setCurrentPeriod] = useState<PayrollPeriod | null>(null);
  const [flhaRequired, setFlhaRequired] = useState(false);
  const [flhaAcknowledgedToday, setFlhaAcknowledgedToday] = useState(false);
  const [adminLockout, setAdminLockout] = useState<{
    active: boolean;
    at: string | null;
    note: string | null;
    shiftStartDate: string | null;
  }>({ active: false, at: null, note: null, shiftStartDate: null });
  const [lastLockoutNoticeAt, setLastLockoutNoticeAt] = useState<string | null>(null);
  const [clockTick, setClockTick] = useState(Date.now());

  const [safetyRecord, setSafetyRecord] = useState<SafetyAcknowledgement | null>(null);
  const [documentRequests, setDocumentRequests] = useState<EmployeeDocumentRequest[]>([]);
  const [showSafetyChecklist, setShowSafetyChecklist] = useState(false);
  const [savingSafety, setSavingSafety] = useState(false);
  const [pendingClockIn, setPendingClockIn] = useState(false);

  const [safetyForm, setSafetyForm] = useState<SafetyFormState>({
    ppe_checked: false,
    tools_checked: false,
    area_safe_checked: false,
    hazards_understood_checked: false,
    site_rules_checked: false,
    reporting_checked: false,
    agreed: false,
  });

  async function handleAddressPress() {
    if (!jobsite?.address) return;

    Alert.alert("Jobsite Address", jobsite.address, [
      {
        text: "Open in Apple Maps",
        onPress: async () => {
          const url = `http://maps.apple.com/?q=${encodeURIComponent(jobsite.address)}`;
          await Linking.openURL(url);
        },
      },
      {
        text: "Open in Google Maps",
        onPress: async () => {
          const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(jobsite.address)}`;
          await Linking.openURL(url);
        },
      },
      {
        text: "Copy Address",
        onPress: async () => {
          await Clipboard.setStringAsync(jobsite.address);
          Alert.alert("Copied", "Address copied to clipboard.");
        },
      },
      {
        text: "Cancel",
        style: "cancel",
      },
    ]);
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    void loadAll();
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadAll();
    }, [])
  );

  useEffect(() => {
    const id = setInterval(() => setClockTick(Date.now()), 60 * 1000);
    return () => clearInterval(id);
  }, []);

  const adminLockoutActiveToday = useMemo(() => {
    // Lockout applies to the shift start date, not the admin clock-out date.
    if (!adminLockout.active) return false;
    const lockoutDate = adminLockout.shiftStartDate || getLocalDateFromIso(adminLockout.at);
    const today = getTodayLocalDate();
    return lockoutDate === today;
  }, [adminLockout, clockTick]);

  useEffect(() => {
    if (!adminLockoutActiveToday || !adminLockout.at) return;
    if (lastLockoutNoticeAt === adminLockout.at) return;

    const detail = adminLockout.note?.trim()
      ? `\nReason: ${adminLockout.note}`
      : "";

    Alert.alert(
      "Clock-in locked by admin",
      `You were clocked out by admin at ${formatDateTimeShort(adminLockout.at)}.${detail}`
    );
    setLastLockoutNoticeAt(adminLockout.at);
  }, [adminLockout, adminLockoutActiveToday, lastLockoutNoticeAt]);

function isPrivileged() {
return employee?.role === "admin" || employee?.role === "manager";
}

function hasShiftToday(site: Jobsite | null) {
if (!site) return false;
if (!site.active) return false;
if (!site.shift_start_time?.trim()) return false;
if (!site.shift_end_time?.trim()) return false;
return true;
}

function getClockInWindow(site: Jobsite | null) {
if (!site?.shift_start_time || !site?.shift_end_time) return null;

const shiftStart = combineTodayAndTime(site.shift_start_time);
const shiftEnd = combineTodayAndTime(site.shift_end_time);
const clockInOpen = new Date(shiftStart.getTime() - 5 * 60 * 1000);

return { shiftStart, shiftEnd, clockInOpen };
}

function getClockInWindowStatus(site: Jobsite | null) {
const window = getClockInWindow(site);

if (!window) {
return { allowed: false, reason: "missing_window", window: null as any };
}

const now = new Date();

if (now < window.clockInOpen) {
return { allowed: false, reason: "too_early", window };
}

if (now > window.shiftEnd) {
return { allowed: false, reason: "too_late", window };
}

return { allowed: true, reason: "ok", window };
}

function workerCanUseJobsite(site: Jobsite | null) {
if (!site) return false;
if (!site.active) return false;
if (!site.address?.trim()) return false;
if (site.latitude === null || site.longitude === null) return false;
if (!site.radius_meters || site.radius_meters <= 0) return false;
if (!site.shift_start_time?.trim()) return false;
if (!site.shift_end_time?.trim()) return false;
return true;
}

function isSafetyCompleteForToday() {
return !!safetyRecord?.agreed;
}

function isFlhaCompleteForToday() {
return !flhaRequired || flhaAcknowledgedToday;
}

function isSafetyFormComplete() {
return (
safetyForm.ppe_checked &&
safetyForm.tools_checked &&
safetyForm.area_safe_checked &&
safetyForm.hazards_understood_checked &&
safetyForm.site_rules_checked &&
safetyForm.reporting_checked &&
safetyForm.agreed
);
}

async function getOrCreateCurrentPayrollPeriod() {
const current = getSemiMonthlyPeriod();

const { data: existingRows, error: findError } = await supabase
.from("payroll_periods")
.select("id, start_date, end_date, pay_date, status")
.eq("start_date", current.start_date)
.eq("end_date", current.end_date)
.order("created_at", { ascending: false })
.limit(1);

if (findError) throw findError;

const existing = Array.isArray(existingRows) ? existingRows[0] : null;
if (existing) return existing as PayrollPeriod;

const { data: created, error: createError } = await supabase
.from("payroll_periods")
.insert({
start_date: current.start_date,
end_date: current.end_date,
pay_date: current.pay_date,
status: "draft",
})
.select("id, start_date, end_date, pay_date, status")
.single();

if (createError) throw createError;
return created as PayrollPeriod;
}

async function getCoords() {
const { status } = await Location.requestForegroundPermissionsAsync();

if (status !== "granted") {
Alert.alert("Permission denied", "Location permission is required.");
return null;
}

const loc = await Location.getCurrentPositionAsync({});
return loc.coords;
}

async function checkGeofence(coords: { latitude: number; longitude: number }) {
if (
!jobsite ||
jobsite.latitude === null ||
jobsite.longitude === null ||
!jobsite.radius_meters
) {
return false;
}

const distance = getDistance(
{ latitude: coords.latitude, longitude: coords.longitude },
{ latitude: jobsite.latitude, longitude: jobsite.longitude }
);

  //Optional debug alert for testing GPS mismatch.
  // Uncomment this if you want to compare your phone GPS to the stored jobsite GPS.

  // Alert.alert(
  //   "Debug Location",
  //   `You: ${coords.latitude}, ${coords.longitude}\nJobsite: ${jobsite.latitude}, ${jobsite.longitude}\nDistance: ${distance}m`
  // );

if (distance > jobsite.radius_meters) {
Alert.alert(
"Too far from jobsite",
`You must be within ${jobsite.radius_meters} meters of the assigned jobsite.`
);
return false;
}

return true;
}

async function loadSafetyAcknowledgement(employeeId: string, jobsiteId: string) {
const today = getTodayLocalDate();

const { data, error } = await supabase
.from("safety_acknowledgements")
.select("*")
.eq("employee_id", employeeId)
.eq("jobsite_id", jobsiteId)
.eq("shift_date", today)
.maybeSingle();

if (error) {
console.log("Safety load error:", error.message);
setSafetyRecord(null);
return;
}

if (data) {
const typedData = data as SafetyAcknowledgement;
setSafetyRecord(typedData);
setSafetyForm({
ppe_checked: typedData.ppe_checked,
tools_checked: typedData.tools_checked,
area_safe_checked: typedData.area_safe_checked,
hazards_understood_checked: typedData.hazards_understood_checked,
site_rules_checked: typedData.site_rules_checked,
reporting_checked: typedData.reporting_checked,
agreed: typedData.agreed,
});
} else {
setSafetyRecord(null);
setSafetyForm({
ppe_checked: false,
tools_checked: false,
area_safe_checked: false,
hazards_understood_checked: false,
site_rules_checked: false,
reporting_checked: false,
agreed: false,
});
}
}

async function loadTodayFlhaStatus(employeeId: string, site: Jobsite | null) {
if (!site) {
setFlhaRequired(false);
setFlhaAcknowledgedToday(false);
return;
}

const required = Boolean(site.flha_required_before_clock_in);
setFlhaRequired(required);

if (!required) {
setFlhaAcknowledgedToday(true);
return;
}

const today = getTodayLocalDate();
const utcToday = new Date().toISOString().slice(0, 10);
const datesToTry = utcToday !== today ? [today, utcToday] : [today];

let resolvedForm: { id: string } | null = null;
for (const d of datesToTry) {
  const { data, error } = await supabase
    .from("flha_forms")
    .select("id")
    .eq("jobsite_id", site.id)
    .eq("form_date", d)
    .eq("status", "published")
    .maybeSingle();
  if (error) break;
  if (data) { resolvedForm = data as { id: string }; break; }
}

if (!resolvedForm) {
setFlhaAcknowledgedToday(false);
return;
}

const { data: ack, error: ackError } = await supabase
.from("flha_acknowledgements")
.select("id")
.eq("flha_id", resolvedForm.id)
.eq("employee_id", employeeId)
.maybeSingle();

if (ackError) {
setFlhaAcknowledgedToday(false);
return;
}

setFlhaAcknowledgedToday(Boolean(ack));
}

async function getLatestTodayLog(employeeId: string) {
const { startIso, endIso } = getTodayUtcRange();

const { data, error } = await supabase
  .from("worker_time_logs")
  .select("action, created_at, created_by_role, notes, payroll_period_id")
  .eq("employee_id", employeeId)
  .gte("created_at", startIso)
  .lt("created_at", endIso)
  .order("created_at", { ascending: false })
  .limit(1)
  .maybeSingle();

if (error) return null;
return (data as {
  action: "clock_in" | "clock_out";
  created_by_role?: string | null;
  created_at: string;
  notes?: string | null;
  payroll_period_id?: string | null;
} | null);
}

async function getShiftStartDateForAdminClockOut(
  employeeId: string,
  adminClockOutAt: string,
  payrollPeriodId?: string | null
) {
  let query = supabase
    .from("worker_time_logs")
    .select("created_at")
    .eq("employee_id", employeeId)
    .eq("action", "clock_in")
    .lte("created_at", adminClockOutAt)
    .order("created_at", { ascending: false })
    .limit(1);

  if (payrollPeriodId) {
    query = query.eq("payroll_period_id", payrollPeriodId);
  }

  const { data, error } = await query;
  if (error) return getLocalDateFromIso(adminClockOutAt);

  const latestClockInAt = Array.isArray(data) && data[0]?.created_at ? data[0].created_at : null;
  return getLocalDateFromIso(latestClockInAt || adminClockOutAt);
}

async function loadAll() {
setLoading(true);

try {
const { data: userData, error: userError } = await supabase.auth.getUser();

if (userError || !userData.user?.email) {
setLoading(false);
return;
}

const email = userData.user.email;
const userId = userData.user.id;

// Prefer user_id lookup (matches FLHA tab resolution) with email fallback
let emp: any = null;
const { data: empById } = await supabase
  .from("employees")
  .select(
    "id, first_name, last_name, email, role, hourly_rate, status, jobsite_id, app_access_enabled"
  )
  .eq("user_id", userId)
  .maybeSingle();

if (empById) {
  emp = empById;
} else {
  const { data: empByEmail } = await supabase
    .from("employees")
    .select(
      "id, first_name, last_name, email, role, hourly_rate, status, jobsite_id, app_access_enabled"
    )
    .eq("email", email)
    .maybeSingle();
  emp = empByEmail;
}

if (!emp) {
  Alert.alert(
    "Access denied",
    "Your account is not authorized. Contact administrator."
  );
  await supabase.auth.signOut();
  setLoading(false);
  return;
}

if (!emp.app_access_enabled) {
Alert.alert(
"Access disabled",
"Your app access has been disabled. Contact administrator."
);
await supabase.auth.signOut();
setLoading(false);
return;
}

const typedEmployee = emp as Employee;
setEmployee(typedEmployee);

let currentSite: Jobsite | null = null;

if (typedEmployee.jobsite_id) {
const { data: site, error: siteError } = await supabase
.from("jobsites")
.select("*")
.eq("id", typedEmployee.jobsite_id)
.single();

if (!siteError && site) {
currentSite = site as Jobsite;
setJobsite(currentSite);
} else {
setJobsite(null);
}
} else {
setJobsite(null);
}

const period = await getOrCreateCurrentPayrollPeriod();
setCurrentPeriod(period);

const { data: logsData, error: logsError } = await supabase
.from("worker_time_logs")
.select("id, action, created_at, payroll_period_id, created_by_role")
.eq("employee_id", typedEmployee.id)
.eq("payroll_period_id", period.id)
.order("created_at", { ascending: false });

if (!logsError && logsData) {
const typedLogs = logsData as WorkerLog[];
setLogs(typedLogs);
} else {
setLogs([]);
}

const latestTodayLog = await getLatestTodayLog(typedEmployee.id);
if (latestTodayLog?.action === "clock_in") {
  setStatus("Clocked in");
  setAdminLockout({ active: false, at: null, note: null, shiftStartDate: null });
} else if (latestTodayLog?.action === "clock_out" && latestTodayLog?.created_by_role === "admin") {
  const shiftStartDate = await getShiftStartDateForAdminClockOut(
    typedEmployee.id,
    latestTodayLog.created_at,
    latestTodayLog.payroll_period_id || null
  );
  setStatus("Clocked out by admin");
  setAdminLockout({
    active: true,
    at: latestTodayLog.created_at,
    note: latestTodayLog.notes || null,
    shiftStartDate,
  });
} else if (latestTodayLog?.action === "clock_out") {
  setStatus("Ready to clock in");
  setAdminLockout({ active: false, at: null, note: null, shiftStartDate: null });
} else {
  setStatus("Ready to clock in");
  setAdminLockout({ active: false, at: null, note: null, shiftStartDate: null });
}

if (typedEmployee.id && currentSite?.id) {
await loadSafetyAcknowledgement(typedEmployee.id, currentSite.id);
await loadTodayFlhaStatus(typedEmployee.id, currentSite);
} else {
setSafetyRecord(null);
setFlhaRequired(false);
setFlhaAcknowledgedToday(false);
}

const { data: requestsData, error: requestsError } = await supabase
.from("employee_document_requests")
.select("id, document_type, status, request_note, requested_at, submitted_at, reviewed_at, submit_note")
.eq("employee_id", typedEmployee.id)
.order("requested_at", { ascending: false });

if (!requestsError && requestsData) {
setDocumentRequests(requestsData as EmployeeDocumentRequest[]);
} else {
setDocumentRequests([]);
}
} catch (error: any) {
Alert.alert("Load failed", error?.message || "Failed to load dashboard.");
} finally {
setLoading(false);
}
}

const fullName =
`${employee?.first_name || ""} ${employee?.last_name || ""}`.trim() || "Worker Name";

const hoursThisPeriod = useMemo(() => calculateHours(logs), [logs]);

const pendingDocumentRequests = useMemo(
  () => documentRequests.filter((item) => item.status === "requested"),
  [documentRequests]
);

const workerBlocked = !isPrivileged() && !workerCanUseJobsite(jobsite);
const latestDriversRequest = pendingDocumentRequests.find(
(item) => item.document_type === "drivers_license"
);
const latestTicketRequest = pendingDocumentRequests.find(
(item) => item.document_type === "construction_ticket"
);

async function saveSafetyChecklist() {
if (!employee?.id || !jobsite?.id) {
Alert.alert("Missing data", "Employee or jobsite is missing.");
return;
}

if (!isSafetyFormComplete()) {
Alert.alert(
"Checklist incomplete",
"Please check all safety items and agree before continuing."
);
return;
}

setSavingSafety(true);

try {
const today = getTodayLocalDate();

const payload = {
employee_id: employee.id,
jobsite_id: jobsite.id,
shift_date: today,
ppe_checked: safetyForm.ppe_checked,
tools_checked: safetyForm.tools_checked,
area_safe_checked: safetyForm.area_safe_checked,
hazards_understood_checked: safetyForm.hazards_understood_checked,
site_rules_checked: safetyForm.site_rules_checked,
reporting_checked: safetyForm.reporting_checked,
agreed: safetyForm.agreed,
};

const { data, error } = await supabase
.from("safety_acknowledgements")
.upsert(payload, {
onConflict: "employee_id,jobsite_id,shift_date",
})
.select("*")
.single();

if (error) throw error;

setSafetyRecord(data as SafetyAcknowledgement);
setShowSafetyChecklist(false);

if (pendingClockIn) {
setPendingClockIn(false);
await continueClockIn();
return;
}

Alert.alert("Safety checklist complete", "You can now clock in.");
} catch (error: any) {
Alert.alert("Save failed", error?.message || "Failed to save checklist.");
} finally {
setSavingSafety(false);
}
}

async function continueClockIn() {
if (!employee?.id) {
Alert.alert("Missing employee", "This account is not linked to an employee record yet.");
return;
}

try {
const period = await getOrCreateCurrentPayrollPeriod();
setCurrentPeriod(period);

const coords = await getCoords();
if (!coords) return;

if (!isPrivileged()) {
const insideZone = await checkGeofence(coords);
if (!insideZone) return;
}

const { error } = await supabase.from("worker_time_logs").insert({
employee_id: employee.id,
action: "clock_in",
latitude: coords.latitude,
longitude: coords.longitude,
location_label: jobsite?.address || "Current jobsite",
created_at: new Date().toISOString(),
payroll_period_id: period.id,
});

if (error) {
Alert.alert("Clock in failed", error.message);
return;
}

setStatus("Clocked in");
await loadAll();
Alert.alert("Success", "You are now clocked in.");
} catch (error: any) {
Alert.alert("Clock in failed", error?.message || "Failed to clock in.");
}
}

async function handleClockIn() {
if (!employee?.id) {
Alert.alert("Missing employee", "This account is not linked to an employee record yet.");
return;
}

try {
const period = await getOrCreateCurrentPayrollPeriod();
setCurrentPeriod(period);

if (!isPrivileged()) {
      const latestTodayLog = await getLatestTodayLog(employee.id);
      if (latestTodayLog?.action === "clock_out" && latestTodayLog?.created_by_role === "admin") {
        const shiftStartDate = await getShiftStartDateForAdminClockOut(
          employee.id,
          latestTodayLog.created_at,
          latestTodayLog.payroll_period_id || null
        );
        const today = getTodayLocalDate();
        if (shiftStartDate === today) {
        const detail = latestTodayLog.notes?.trim()
          ? `\nReason: ${latestTodayLog.notes}`
          : "";
        Alert.alert(
          "Clock-in restricted",
          `An admin clocked you out today at ${formatDateTimeShort(latestTodayLog.created_at)}. Only admin can clock you back in for today.${detail}`
        );
        return;
        }
      }

      // Live re-query so acknowledgement made in the FLHA tab is picked up
      // without requiring a full app reload.
      let flhaNowComplete = !jobsite?.flha_required_before_clock_in;
      if (jobsite?.flha_required_before_clock_in && employee?.id) {
        const today = getTodayLocalDate();
        const utcToday = new Date().toISOString().slice(0, 10);
        const datesToTry = utcToday !== today ? [today, utcToday] : [today];
        let liveForm: { id: string } | null = null;
        for (const d of datesToTry) {
          const { data } = await supabase
            .from("flha_forms")
            .select("id")
            .eq("jobsite_id", jobsite.id)
            .eq("form_date", d)
            .eq("status", "published")
            .maybeSingle();
          if (data) { liveForm = data as { id: string }; break; }
        }

        if (liveForm) {
          const { data: liveAck } = await supabase
            .from("flha_acknowledgements")
            .select("id")
            .eq("flha_id", liveForm.id)
            .eq("employee_id", employee.id)
            .maybeSingle();
          flhaNowComplete = Boolean(liveAck);
          // Keep local state in sync
          setFlhaAcknowledgedToday(flhaNowComplete);
        }
      }

      if (!flhaNowComplete) {
        Alert.alert(
          "FLHA required",
          "You must review and acknowledge today's FLHA before clocking in.",
          [
            { text: "Cancel", style: "cancel" },
            { text: "Go to FLHA", onPress: () => router.push("/(tabs)/flha") },
          ]
        );
        return;
      }

      if (!jobsite || !hasShiftToday(jobsite)) {
        Alert.alert("No shift", "No shift scheduled for today.");
        return;
      }

if (!workerCanUseJobsite(jobsite)) {
Alert.alert(
"Clock in not allowed",
"Your assigned jobsite is not fully configured. Please contact admin."
);
return;
}

const clockWindow = getClockInWindowStatus(jobsite);

if (!clockWindow.allowed) {
if (clockWindow.reason === "too_early") {
Alert.alert(
"Too early",
`Your shift starts at ${formatTimeLabel(
jobsite.shift_start_time
)}. Clock in opens at ${formatWindowTime(clockWindow.window.clockInOpen)}.`
);
return;
}

if (clockWindow.reason === "too_late") {
Alert.alert(
"Shift ended",
`Clock in is no longer allowed because your shift ended at ${formatTimeLabel(
jobsite.shift_end_time
)}.`
);
return;
}

Alert.alert("Unavailable", "Clock-in window is not available.");
return;
}

if (!isSafetyCompleteForToday()) {
setPendingClockIn(true);
setShowSafetyChecklist(true);
return;
}
}

await continueClockIn();
} catch (error: any) {
Alert.alert("Clock in failed", error?.message || "Failed to clock in.");
}
}

async function handleClockOut() {
if (!employee?.id) {
Alert.alert("Missing employee", "This account is not linked to an employee record yet.");
return;
}

try {
const period = await getOrCreateCurrentPayrollPeriod();
setCurrentPeriod(period);

const { error } = await supabase.from("worker_time_logs").insert({
employee_id: employee.id,
action: "clock_out",
location_label: "Clocked out from mobile app",
created_at: new Date().toISOString(),
payroll_period_id: period.id,
});

if (error) {
Alert.alert("Clock out failed", error.message);
return;
}

setStatus("Ready to clock in");
await loadAll();
} catch (error: any) {
Alert.alert("Clock out failed", error?.message || "Failed to clock out.");
}
}

function renderChecklistItem(
label: string,
value: boolean,
key: keyof SafetyFormState
) {
return (
<TouchableOpacity
style={[styles.checkRow, value ? styles.checkRowActive : null]}
onPress={() => setSafetyForm((prev) => ({ ...prev, [key]: !prev[key] }))}
activeOpacity={0.8}
>
<View style={[styles.checkBox, value ? styles.checkBoxActive : null]}>
{value ? <Text style={styles.checkMark}>✓</Text> : null}
</View>
<Text style={styles.checkLabel}>{label}</Text>
</TouchableOpacity>
);
}

return (
  <ScreenBackground>
    <ScrollView style={[styles.container, { backgroundColor: 'transparent' }]} contentContainerStyle={styles.content}>
      <LogoHeader />

      {/* Header */}
      <Card style={styles.headerCard}>
        <ThemedText type="title" style={styles.title}>Dashboard</ThemedText>
        <ThemedText style={styles.subtitle}>Welcome back, {fullName}</ThemedText>
      </Card>

      {/* Today */}
      <Card style={styles.card}>
        <ThemedText style={styles.sectionLabel}>Today</ThemedText>
        <View style={styles.row}>
          <ThemedText style={styles.label}>Status</ThemedText>
          <ThemedText style={styles.value}>{status}</ThemedText>
        </View>
        <View style={styles.row}>
          <ThemedText style={styles.label}>Shift Start</ThemedText>
          <ThemedText style={styles.value}>{formatTimeLabel(jobsite?.shift_start_time || null)}</ThemedText>
        </View>
        <View style={styles.row}>
          <ThemedText style={styles.label}>Shift End</ThemedText>
          <ThemedText style={styles.value}>{formatTimeLabel(jobsite?.shift_end_time || null)}</ThemedText>
        </View>
        {currentPeriod && (
          <>
            <View style={styles.row}>
              <ThemedText style={styles.label}>Pay Period</ThemedText>
              <ThemedText style={styles.value}>
                {formatDateLabel(currentPeriod.start_date)} – {formatDateLabel(currentPeriod.end_date)}
              </ThemedText>
            </View>
            <View style={styles.row}>
              <ThemedText style={styles.label}>Pay Date</ThemedText>
              <ThemedText style={styles.value}>{formatDateLabel(currentPeriod.pay_date)}</ThemedText>
            </View>
          </>
        )}
      </Card>

      {/* Jobsite */}
      <Card style={styles.card}>
        <ThemedText style={styles.sectionLabel}>Assigned Jobsite</ThemedText>
        {jobsite ? (
          <>
            <ThemedText style={styles.jobsiteName}>{jobsite.name}</ThemedText>
            <TouchableOpacity onPress={handleAddressPress} activeOpacity={0.7}>
              <ThemedText style={styles.addressLink}>{jobsite.address}</ThemedText>
            </TouchableOpacity>
            <View style={styles.row}>
              <ThemedText style={styles.label}>Shift</ThemedText>
              <ThemedText style={styles.value}>
                {formatTimeLabel(jobsite.shift_start_time)} – {formatTimeLabel(jobsite.shift_end_time)}
              </ThemedText>
            </View>
            <View style={styles.row}>
              <ThemedText style={styles.label}>Safety checklist</ThemedText>
              <ThemedText style={[styles.value, isSafetyCompleteForToday() ? styles.successText : styles.pendingText]}>
                {isSafetyCompleteForToday() ? "Completed" : "Pending"}
              </ThemedText>
            </View>
            <View style={styles.row}>
              <ThemedText style={styles.label}>FLHA today</ThemedText>
              <ThemedText style={[styles.value, isFlhaCompleteForToday() ? styles.successText : styles.pendingText]}>
                {isFlhaCompleteForToday() ? "Completed" : "Pending"}
              </ThemedText>
            </View>
          </>
        ) : (
          <ThemedText style={styles.warningText}>No jobsite assigned.</ThemedText>
        )}
      </Card>
      {!isPrivileged() && flhaRequired && !flhaAcknowledgedToday && (
        <TouchableOpacity
          style={styles.infoBanner}
          onPress={() => router.push("/(tabs)/flha")}
          activeOpacity={0.8}
        >
          <ThemedText style={styles.infoBannerText}>
            FLHA acknowledgment is required before clock-in. Tap here to complete FLHA.
          </ThemedText>
        </TouchableOpacity>
      )}
      {!isPrivileged() && !isSafetyCompleteForToday() && (
        <TouchableOpacity
          style={styles.infoBanner}
          onPress={() => { setPendingClockIn(false); setShowSafetyChecklist(true); }}
          activeOpacity={0.8}
        >
          <ThemedText style={styles.infoBannerText}>
            Complete today’s safety checklist before clocking in. Tap here to open it.
          </ThemedText>
        </TouchableOpacity>
      )}
      {!isPrivileged() && adminLockoutActiveToday && (
        <View style={styles.adminLockBanner}>
          <ThemedText style={styles.adminLockBannerTitle}>Clock-in locked by admin</ThemedText>
          <ThemedText style={styles.adminLockBannerText}>
            Clocked out at {formatDateTimeShort(adminLockout.at)}.
          </ThemedText>
          {!!adminLockout.note && (
            <ThemedText style={styles.adminLockBannerText}>Reason: {adminLockout.note}</ThemedText>
          )}
        </View>
      )}

      {!isPrivileged() && (latestDriversRequest || latestTicketRequest) && (
        <Card style={styles.card}>
          <ThemedText style={styles.sectionLabel}>Document Requests</ThemedText>
          <>
            {latestDriversRequest && (
                <View style={styles.docRequestItem}>
                  <ThemedText style={styles.docRequestTitle}>{documentTypeLabel("drivers_license")}</ThemedText>
                  <ThemedText style={styles.docRequestStatus}>Status: {latestDriversRequest.status}</ThemedText>
                  <ThemedText style={styles.docRequestMeta}>
                    Requested: {formatDateTimeShort(latestDriversRequest.requested_at)}
                  </ThemedText>
                  {!!latestDriversRequest.request_note && (
                    <ThemedText style={styles.docRequestMeta}>Note: {latestDriversRequest.request_note}</ThemedText>
                  )}
                </View>
              )}
              {latestTicketRequest && (
                <View style={styles.docRequestItem}>
                  <ThemedText style={styles.docRequestTitle}>{documentTypeLabel("construction_ticket")}</ThemedText>
                  <ThemedText style={styles.docRequestStatus}>Status: {latestTicketRequest.status}</ThemedText>
                  <ThemedText style={styles.docRequestMeta}>
                    Requested: {formatDateTimeShort(latestTicketRequest.requested_at)}
                  </ThemedText>
                  {!!latestTicketRequest.request_note && (
                    <ThemedText style={styles.docRequestMeta}>Note: {latestTicketRequest.request_note}</ThemedText>
                  )}
                </View>
              )}
          </>
          <TouchableOpacity
            style={styles.docRequestButton}
            onPress={() => router.push("/(tabs)/documents")}
            activeOpacity={0.8}
          >
            <ThemedText style={styles.docRequestButtonText}>Open Documents</ThemedText>
          </TouchableOpacity>
        </Card>
      )}

      <TouchableOpacity
        style={[
          styles.clockIn,
          status === "Clocked in" || workerBlocked || adminLockoutActiveToday ? styles.disabledButton : null,
        ]}
        onPress={handleClockIn}
        disabled={status === "Clocked in" || loading || workerBlocked || adminLockoutActiveToday}
      >
        <ThemedText style={styles.btnText}>
          {status === "Clocked in" ? "Already Clocked In" : "Clock In"}
        </ThemedText>
      </TouchableOpacity>

      <TouchableOpacity
        style={[
          styles.clockOut,
          status !== "Clocked in" ? styles.disabledLightButton : null,
        ]}
        onPress={handleClockOut}
        disabled={status !== "Clocked in" || loading}
      >
        <ThemedText style={styles.clockOutText}>Clock Out</ThemedText>
      </TouchableOpacity>

      <Card style={styles.card}>
        <ThemedText style={styles.sectionLabel}>Quick Info</ThemedText>
        <View style={styles.row}>
          <ThemedText style={styles.label}>Hours this period</ThemedText>
          <ThemedText style={styles.value}>{hoursThisPeriod}</ThemedText>
        </View>
        <View style={styles.row}>
          <ThemedText style={styles.label}>Role</ThemedText>
          <ThemedText style={styles.value}>{employee?.role || "Not set"}</ThemedText>
        </View>
        <View style={styles.row}>
          <ThemedText style={styles.label}>Status</ThemedText>
          <ThemedText style={styles.value}>{employee?.status || "Not set"}</ThemedText>
        </View>
      </Card>
    </ScrollView>

<Modal
visible={showSafetyChecklist}
transparent
animationType="slide"
onRequestClose={() => {
if (!savingSafety) {
setPendingClockIn(false);
setShowSafetyChecklist(false);
}
}}
>
<View style={styles.modalOverlay}>
<View style={styles.modalCard}>
<Text style={styles.modalTitle}>Today’s Safety Checklist</Text>
<Text style={styles.modalSubtitle}>
Please review today’s safety checklist before clocking in.
</Text>

<ScrollView
style={styles.modalScroll}
contentContainerStyle={styles.modalScrollContent}
showsVerticalScrollIndicator={false}
>
{renderChecklistItem("I am wearing required PPE", safetyForm.ppe_checked, "ppe_checked")}
{renderChecklistItem(
"I inspected tools and equipment",
safetyForm.tools_checked,
"tools_checked"
)}
{renderChecklistItem(
"My work area is safe and clear",
safetyForm.area_safe_checked,
"area_safe_checked"
)}
{renderChecklistItem(
"I understand today’s hazards",
safetyForm.hazards_understood_checked,
"hazards_understood_checked"
)}
{renderChecklistItem(
"I will follow site safety rules",
safetyForm.site_rules_checked,
"site_rules_checked"
)}
{renderChecklistItem(
"I will report unsafe conditions immediately",
safetyForm.reporting_checked,
"reporting_checked"
)}
{renderChecklistItem(
"I agree to follow all safety requirements today",
safetyForm.agreed,
"agreed"
)}
</ScrollView>

<View style={styles.modalActions}>
<TouchableOpacity
style={styles.modalSecondaryButton}
onPress={() => {
if (!savingSafety) {
setPendingClockIn(false);
setShowSafetyChecklist(false);
}
}}
disabled={savingSafety}
>
<Text style={styles.modalSecondaryButtonText}>Cancel</Text>
</TouchableOpacity>

<TouchableOpacity
style={[
styles.modalPrimaryButton,
!isSafetyFormComplete() || savingSafety ? styles.disabledButton : null,
]}
onPress={saveSafetyChecklist}
disabled={!isSafetyFormComplete() || savingSafety}
>
<Text style={styles.modalPrimaryButtonText}>
{savingSafety ? "Saving..." : "I Agree"}
</Text>
</TouchableOpacity>
</View>
</View>
</View>
</Modal>
  </ScreenBackground>
);
}

function calculateHours(logs: WorkerLog[]) {
const sorted = [...logs].sort(
(a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
);

let totalMs = 0;
let lastIn: Date | null = null;

for (const log of sorted) {
if (log.action === "clock_in") {
lastIn = new Date(log.created_at);
} else if (log.action === "clock_out" && lastIn) {
totalMs += new Date(log.created_at).getTime() - lastIn.getTime();
lastIn = null;
}
}

const hours = totalMs / (1000 * 60 * 60);
return `${hours.toFixed(2)} hrs`;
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
    marginTop: 6,
    fontSize: 15,
    color: "#64748b",
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#e7e7e7",
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: "#4b5563",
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
  jobsiteName: {
    fontSize: 17,
    fontWeight: "700",
    color: "#111",
    marginBottom: 6,
  },
  addressLink: {
    fontSize: 14,
    color: "#2563eb",
    textDecorationLine: "underline",
    marginBottom: 10,
  },
  warningText: {
    fontSize: 14,
    color: "#b45309",
    fontWeight: "600",
  },
  pendingText: {
    color: "#b45309",
    fontWeight: "600",
  },
  successText: {
    color: "#15803d",
    fontWeight: "600",
  },
  emptyText: {
    fontSize: 14,
    color: "#666",
    marginTop: 4,
  },
  infoBanner: {
    backgroundColor: "#fff7ed",
    borderWidth: 1,
    borderColor: "#fdba74",
    padding: 14,
    borderRadius: 14,
  },
  infoBannerText: {
    color: "#9a3412",
    fontSize: 14,
    fontWeight: "600",
  },
  adminLockBanner: {
    backgroundColor: "#fef2f2",
    borderWidth: 1,
    borderColor: "#fca5a5",
    padding: 14,
    borderRadius: 14,
  },
  adminLockBannerTitle: {
    color: "#991b1b",
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 6,
  },
  adminLockBannerText: {
    color: "#7f1d1d",
    fontSize: 14,
    fontWeight: "600",
  },
  docRequestItem: {
    marginTop: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 10,
    backgroundColor: "#f9fafb",
  },
  docRequestTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#111827",
  },
  docRequestStatus: {
    marginTop: 4,
    fontSize: 13,
    fontWeight: "600",
    color: "#1f2937",
  },
  docRequestMeta: {
    marginTop: 3,
    fontSize: 12,
    color: "#4b5563",
  },
  docRequestButton: {
    marginTop: 12,
    backgroundColor: "#0f172a",
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: "center",
  },
  docRequestButtonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "700",
  },
  clockIn: {
    backgroundColor: "#2563eb",
    padding: 16,
    borderRadius: 16,
    alignItems: "center",
  },
  clockOut: {
    backgroundColor: "#fff",
    padding: 16,
    borderRadius: 16,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#d1d5db",
  },
  disabledButton: {
    backgroundColor: "#a3a3a3",
  },
  disabledLightButton: {
    backgroundColor: "#f3f4f6",
  },
  btnText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 18,
  },
  clockOutText: {
    color: "#111",
    fontWeight: "700",
    fontSize: 18,
  },
  // Modal
  checkRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: "#e5e5e5",
    borderRadius: 12,
    marginBottom: 10,
    backgroundColor: "#fff",
  },
  checkRowActive: {
    borderColor: "#111",
    backgroundColor: "#f3f4f6",
  },
  checkBox: {
    width: 24,
    height: 24,
    borderWidth: 1,
    borderColor: "#999",
    borderRadius: 6,
    marginRight: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
  },
  checkBoxActive: {
    backgroundColor: "#111",
    borderColor: "#111",
  },
  checkMark: {
    color: "#fff",
    fontWeight: "700",
  },
  checkLabel: {
    flex: 1,
    color: "#222",
    fontSize: 15,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: "#fff",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 20,
    paddingHorizontal: 20,
    paddingBottom: 26,
    maxHeight: "85%",
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: "#111",
    marginBottom: 6,
  },
  modalSubtitle: {
    fontSize: 14,
    color: "#666",
    marginBottom: 16,
    lineHeight: 20,
  },
  modalScroll: {
    maxHeight: 430,
  },
  modalScrollContent: {
    paddingBottom: 8,
  },
  modalActions: {
    flexDirection: "row",
    gap: 12,
    marginTop: 14,
  },
  modalSecondaryButton: {
    flex: 1,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#d1d5db",
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: "center",
  },
  modalSecondaryButtonText: {
    color: "#111",
    fontWeight: "700",
    fontSize: 16,
  },
  modalPrimaryButton: {
    flex: 1,
    backgroundColor: "#000",
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: "center",
  },
  modalPrimaryButtonText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 16,
  },
});
