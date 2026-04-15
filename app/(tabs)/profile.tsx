import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { supabase } from "../../lib/supabase";

type Employee = {
first_name: string | null;
last_name: string | null;
email: string;
role: string | null;
hourly_rate: number | null;
status: string | null;
};

export default function ProfileScreen() {
const [employee, setEmployee] = useState<Employee | null>(null);

useEffect(() => {
loadEmployee();
}, []);

async function loadEmployee() {
const { data: userData, error: userError } = await supabase.auth.getUser();

if (userError || !userData.user?.email) return;

const email = userData.user.email;

const { data, error } = await supabase
.from("employees")
.select("first_name, last_name, email, role, hourly_rate, status")
.eq("email", email)
.single();

if (error) {
setEmployee({
first_name: "Worker",
last_name: "",
email,
role: "Concrete Worker",
hourly_rate: 0,
status: "draft",
});
return;
}

setEmployee(data);
}

async function handleLogout() {
const { error } = await supabase.auth.signOut();

if (error) {
Alert.alert("Logout failed", error.message);
return;
}

router.replace("/login");
}

const fullName =
`${employee?.first_name || ""} ${employee?.last_name || ""}`.trim() || "Worker";

const email = employee?.email || "worker@test.com";

return (
<View style={styles.container}>
<View style={styles.card}>
<View style={styles.avatar}>
<Text style={styles.avatarText}>{fullName.charAt(0).toUpperCase()}</Text>
</View>

<Text style={styles.name}>{fullName}</Text>
<Text style={styles.email}>{email}</Text>
</View>

<View style={styles.infoCard}>
<Text style={styles.infoTitle}>Employment Info</Text>
<Text style={styles.infoText}>
Role: {employee?.role || "Concrete Worker"}
</Text>

<Text style={styles.infoText}>
Status: {employee?.status || "active"}
</Text>
</View>

<TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
<Text style={styles.logoutText}>Log Out</Text>
</TouchableOpacity>
</View>
);
}

const styles = StyleSheet.create({
container: {
flex: 1,
backgroundColor: "#f7f7f7",
padding: 20,
},
card: {
backgroundColor: "#fff",
borderRadius: 18,
padding: 28,
alignItems: "center",
borderWidth: 1,
borderColor: "#e5e5e5",
marginBottom: 20,
},
avatar: {
width: 110,
height: 110,
borderRadius: 55,
backgroundColor: "#111",
justifyContent: "center",
alignItems: "center",
marginBottom: 20,
},
avatarText: {
color: "#fff",
fontSize: 42,
fontWeight: "700",
},
name: {
fontSize: 28,
fontWeight: "700",
color: "#111",
marginBottom: 8,
},
email: {
fontSize: 16,
color: "#666",
},
infoCard: {
backgroundColor: "#fff",
borderRadius: 18,
padding: 24,
borderWidth: 1,
borderColor: "#e5e5e5",
marginBottom: 20,
},
infoTitle: {
fontSize: 18,
fontWeight: "700",
color: "#111",
marginBottom: 14,
},
infoText: {
fontSize: 16,
color: "#444",
marginBottom: 10,
},
logoutButton: {
backgroundColor: "#111",
borderRadius: 16,
paddingVertical: 18,
alignItems: "center",
},
logoutText: {
color: "#fff",
fontSize: 18,
fontWeight: "700",
},
});
