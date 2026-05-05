import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Linking, StyleSheet, TouchableOpacity, View } from "react-native";
import { ThemedText } from "../../components/themed-text";
import { LogoHeader } from "../../components/LogoHeader";import { ScreenBackground } from '../../components/ScreenBackground';import { Colors, CardStyle } from "../../constants/theme";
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
	<ScreenBackground>
	<View style={[styles.container, { backgroundColor: 'transparent' }]}>
		<View style={styles.card}>
			<View style={styles.avatar}>
				<ThemedText type="title" style={styles.avatarText}>
					{fullName.charAt(0).toUpperCase()}
				</ThemedText>
			</View>
			<ThemedText type="title" style={styles.name}>
				{fullName}
			</ThemedText>
			<ThemedText type="subtitle" style={styles.email}>
				{email}
			</ThemedText>
		</View>
		<View style={styles.infoCard}>
			<ThemedText type="subtitle" style={styles.infoTitle}>
				Employment Info
			</ThemedText>
			<ThemedText style={styles.infoText}>
				Role: {employee?.role || "Concrete Worker"}
			</ThemedText>
			<ThemedText style={styles.infoText}>
				Status: {employee?.status || "active"}
			</ThemedText>
		</View>
		<TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
			<ThemedText type="defaultSemiBold" style={styles.logoutText}>
				Log Out
			</ThemedText>
		</TouchableOpacity>
		<TouchableOpacity
			style={styles.deleteLink}
			onPress={() => Linking.openURL("https://admin.saveonlabourconcrete.com/delete-account")}
		>
			<ThemedText style={styles.deleteLinkText}>
				Request Account & Data Deletion
			</ThemedText>
		</TouchableOpacity>
	</View>
	</ScreenBackground>
);
}

const styles = StyleSheet.create({
	container: {
		flex: 1,
		backgroundColor: Colors.light.background,
		padding: 20,
	},
	card: {
		...CardStyle,
		alignItems: 'center',
		padding: 28,
		marginBottom: 20,
	},
	avatar: {
		width: 110,
		height: 110,
		borderRadius: 55,
		backgroundColor: Colors.light.tint,
		justifyContent: 'center',
		alignItems: 'center',
		marginBottom: 20,
		shadowColor: Colors.light.cardShadow,
		shadowOffset: { width: 0, height: 2 },
		shadowOpacity: 0.12,
		shadowRadius: 8,
		elevation: 2,
	},
	avatarText: {
		color: '#fff',
		fontSize: 42,
		fontWeight: '700',
	},
	name: {
		marginBottom: 8,
	},
	email: {
		marginBottom: 0,
	},
	infoCard: {
		...CardStyle,
		padding: 24,
		marginBottom: 20,
	},
	infoTitle: {
		marginBottom: 14,
	},
	infoText: {
		marginBottom: 10,
	},
	logoutButton: {
		backgroundColor: Colors.light.tint,
		borderRadius: 16,
		paddingVertical: 18,
		alignItems: 'center',
		marginTop: 8,
	},
	logoutText: {
		color: '#fff',
		fontSize: 18,
		fontWeight: '700',
	},
	deleteLink: {
		alignItems: 'center',
		marginTop: 20,
		paddingVertical: 8,
	},
	deleteLinkText: {
		color: '#999',
		fontSize: 13,
		textDecorationLine: 'underline',
	},
});
