import { supabase } from "@/lib/supabase";
import * as Linking from "expo-linking";
import { useState, useEffect } from 'react';
import {
    ActivityIndicator,
    RefreshControl,
    ScrollView,
    StyleSheet,
    TouchableOpacity,
    View,
    Text,
} from "react-native";
import { LogoHeader } from '../../components/LogoHeader';
import { ScreenBackground } from '../../components/ScreenBackground';
import { Card } from '../../components/Card';
import { ThemedText } from '../../components/themed-text';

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
setMessage("PDF not available yet. Ask your admin to generate it from the Paystubs page.");
return;
}

setOpeningId(stub.id);
setMessage("");

try {
const { data, error } = await supabase.storage
.from("paystubs")
.createSignedUrl(stub.file_path, 60 * 10); // 10-min signed URL

if (error || !data?.signedUrl) {
setMessage("Could not open PDF.");
setOpeningId(null);
return;
}

await Linking.openURL(data.signedUrl);
} catch {
setMessage("Could not open PDF.");
} finally {
setOpeningId(null);
}
}

return (
    <ScreenBackground>
    <ScrollView
        style={[styles.screen, { backgroundColor: 'transparent' }]}
        contentContainerStyle={styles.content}
        refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
    >
        <LogoHeader />
        <Card style={styles.headerCard}>
            <ThemedText type="title" style={styles.headerTitle}>My Paystubs</ThemedText>
            <ThemedText style={styles.headerSubtitle}>
                View your payroll history and open your paystub PDFs.
            </ThemedText>
        </Card>

        {!!message && (
            <Card style={styles.messageBox}>
                <ThemedText style={styles.messageText}>{message}</ThemedText>
            </Card>
        )}

        {loading ? (
            <Card style={styles.card}>
                <ActivityIndicator />
                <ThemedText style={styles.loadingText}>Loading paystubs...</ThemedText>
            </Card>
        ) : paystubs.length === 0 ? (
            <Card style={styles.card}>
                <ThemedText type="subtitle" style={styles.emptyTitle}>No paystubs yet</ThemedText>
                <ThemedText style={styles.emptyText}>
                    Your paystubs will appear here after payroll is processed.
                </ThemedText>
            </Card>
        ) : (
            paystubs.map((stub) => (
                <Card key={stub.id} style={styles.card}>
                    <View style={styles.paystubRow}>
                        <View style={{ flex: 1 }}>
                            <ThemedText style={styles.periodInfo}>
                                {fmtDate(stub.payroll_periods?.start_date)} to {fmtDate(stub.payroll_periods?.end_date)} | Pay date {fmtDate(stub.pay_date)} · {stub.payroll_periods?.status || "processed"}
                            </ThemedText>
                        </View>
                        {stub.file_path ? (
                            <TouchableOpacity
                                style={styles.pdfButton}
                                onPress={() => void openPdf(stub)}
                                disabled={openingId === stub.id}
                            >
                                <Text style={styles.pdfText}>
                                    {openingId === stub.id ? "Opening…" : "Open PDF"}
                                </Text>
                            </TouchableOpacity>
                        ) : (
                            <View style={styles.pendingBadge}>
                                <Text style={styles.pendingText}>PDF Pending</Text>
                            </View>
                        )}
                    </View>
                </Card>
            ))
        )}
    </ScrollView>
    </ScreenBackground>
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
},
    pdfButton: {
        alignSelf: 'center',
        backgroundColor: '#2563eb',
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 20,
    },
    pdfText: {
        color: '#fff',
        fontWeight: '600',
    },
    pendingBadge: {
        alignSelf: 'center',
        backgroundColor: '#f1f5f9',
        borderWidth: 1,
        borderColor: '#cbd5e1',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20,
    },
    pendingText: {
        color: '#64748b',
        fontSize: 13,
        fontWeight: '500',
    },
    disabledButton: {
        backgroundColor: "#94a3b8",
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
