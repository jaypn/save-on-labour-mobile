import { supabase } from "@/lib/supabase";
import * as Linking from "expo-linking";
import { useEffect, useState } from "react";
import {
    ActivityIndicator,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from "react-native";

type PaystubRow = {
id: string;
pay_date: string;
file_path: string | null;
payroll_periods?: {
start_date: string;
end_date: string;
status: string;
} | null;
};

function fmtDate(value: string | null | undefined) {
return value || "-";
}

export default function MyPaystubsPage() {
const [loading, setLoading] = useState(true);
const [refreshing, setRefreshing] = useState(false);
const [openingId, setOpeningId] = useState<string | null>(null);
const [paystubs, setPaystubs] = useState<PaystubRow[]>([]);
const [message, setMessage] = useState("");

useEffect(() => {
void loadPaystubs();
}, []);

async function loadPaystubs() {
setLoading(true);
setMessage("");

const {
data: { user },
error: userError,
} = await supabase.auth.getUser();

if (userError || !user) {
setMessage(userError?.message || "No authenticated user found.");
setPaystubs([]);
setLoading(false);
return;
}

const { data: employeeRow, error: employeeError } = await supabase
.from("employees")
.select("id")
.eq("user_id", user.id)
.maybeSingle();

if (employeeError || !employeeRow) {
setMessage(employeeError?.message || "Employee profile not found.");
setPaystubs([]);
setLoading(false);
return;
}

const { data: rows, error: paystubError } = await supabase
.from("payroll_entries")
.select(`
id,
pdf_path,
payroll_periods (
start_date,
end_date,
status,
pay_date
)
`)
.eq("employee_id", employeeRow.id)
.order("id", { ascending: false });

if (paystubError) {
setMessage(paystubError.message);
setPaystubs([]);
setLoading(false);
return;
}

const mapped: PaystubRow[] = (rows || []).map((row: any) => ({
id: row.id,
pay_date: row.payroll_periods?.pay_date || "",
file_path: row.pdf_path || null,
payroll_periods: row.payroll_periods
? {
start_date: row.payroll_periods.start_date,
end_date: row.payroll_periods.end_date,
status: row.payroll_periods.status,
}
: null,
}));

setPaystubs(mapped);
setLoading(false);
}

async function onRefresh() {
setRefreshing(true);
await loadPaystubs();
setRefreshing(false);
}

async function openPdf(stub: PaystubRow) {
if (!stub.file_path) {
setMessage("PDF not ready yet.");
return;
}

setOpeningId(stub.id);
setMessage("");

try {
const { data } = supabase.storage
.from("paystubs")
.getPublicUrl(stub.file_path);

if (!data?.publicUrl) {
setMessage("Could not open PDF.");
setOpeningId(null);
return;
}

await Linking.openURL(data.publicUrl);
} catch {
setMessage("Could not open PDF.");
} finally {
setOpeningId(null);
}
}

return (
<ScrollView
style={styles.screen}
contentContainerStyle={styles.content}
refreshControl={
<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
}
>
<View style={styles.headerCard}>
<Text style={styles.headerTitle}>My Paystubs</Text>
<Text style={styles.headerSubtitle}>
View your payroll history and open your paystub PDFs.
</Text>
</View>

{!!message && (
<View style={styles.messageBox}>
<Text style={styles.messageText}>{message}</Text>
</View>
)}

{loading ? (
<View style={styles.card}>
<ActivityIndicator />
<Text style={styles.loadingText}>Loading paystubs...</Text>
</View>
) : paystubs.length === 0 ? (
<View style={styles.card}>
<Text style={styles.emptyTitle}>No paystubs yet</Text>
<Text style={styles.emptyText}>
Your paystubs will appear here after payroll is processed.
</Text>
</View>
) : (
paystubs.map((stub) => (
<View key={stub.id} style={styles.card}>
<View style={styles.topRow}>
<View style={{ flex: 1 }}>
<Text style={styles.periodTitle}>
{fmtDate(stub.payroll_periods?.start_date)} to{" "}
{fmtDate(stub.payroll_periods?.end_date)}
</Text>
<Text style={styles.smallText}>
Pay date {fmtDate(stub.pay_date)} ·{" "}
{stub.payroll_periods?.status || "processed"}
</Text>
</View>

<TouchableOpacity
style={[
styles.primaryButton,
!stub.file_path && styles.disabledButton,
]}
onPress={() => void openPdf(stub)}
disabled={openingId === stub.id || !stub.file_path}
>
<Text style={styles.primaryButtonText}>
{openingId === stub.id
? "Opening..."
: stub.file_path
? "Open PDF"
: "Not Ready"}
</Text>
</TouchableOpacity>
</View>

<Text style={styles.noteText}>
Tap &quot;Open PDF&quot; to view full paystub details.
</Text>
</View>
))
)}
</ScrollView>
);
}

const styles = StyleSheet.create({
screen: {
flex: 1,
backgroundColor: "#f8fafc",
},
content: {
padding: 16,
gap: 16,
},
headerCard: {
backgroundColor: "#ffffff",
borderRadius: 24,
padding: 20,
borderWidth: 1,
borderColor: "#e2e8f0",
},
headerTitle: {
fontSize: 28,
fontWeight: "700",
color: "#0f172a",
},
headerSubtitle: {
marginTop: 8,
fontSize: 14,
color: "#64748b",
},
messageBox: {
backgroundColor: "#eff6ff",
borderColor: "#bfdbfe",
borderWidth: 1,
borderRadius: 16,
padding: 14,
},
messageText: {
color: "#1d4ed8",
fontSize: 14,
},
card: {
backgroundColor: "#ffffff",
borderRadius: 24,
padding: 18,
borderWidth: 1,
borderColor: "#e2e8f0",
gap: 10,
},
loadingText: {
marginTop: 10,
color: "#64748b",
},
emptyTitle: {
fontSize: 20,
fontWeight: "700",
},
emptyText: {
color: "#64748b",
},
topRow: {
flexDirection: "row",
justifyContent: "space-between",
},
periodTitle: {
fontSize: 18,
fontWeight: "700",
},
smallText: {
marginTop: 4,
color: "#64748b",
fontSize: 13,
},
primaryButton: {
backgroundColor: "#0f172a",
borderRadius: 16,
paddingHorizontal: 14,
paddingVertical: 10,
},
disabledButton: {
backgroundColor: "#94a3b8",
},
primaryButtonText: {
color: "#ffffff",
fontWeight: "600",
},
noteText: {
fontSize: 13,
color: "#64748b",
marginTop: 4,
},
});
