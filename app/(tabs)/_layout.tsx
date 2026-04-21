import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Tabs } from "expo-router";
import { supabase } from "../../lib/supabase";

export default function TabLayout() {
const [userRole, setUserRole] = useState<string | null>(null);

useEffect(() => {
let active = true;

async function loadRole() {
	const {
		data: { user },
	} = await supabase.auth.getUser();

	if (!user || !active) return;

	// Best effort in case the user authenticated on web first and opens mobile later.
	await supabase.rpc("link_employee_to_auth_user");

	const { data } = await supabase
		.from("user_profiles")
		.select("role")
		.eq("id", user.id)
		.maybeSingle();

	let resolvedRole = (data as { role?: string | null } | null)?.role || null;

	if (!resolvedRole) {
		const { data: employeeByUserId } = await supabase
			.from("employees")
			.select("role")
			.eq("user_id", user.id)
			.maybeSingle();

		resolvedRole = (employeeByUserId as { role?: string | null } | null)?.role || null;
	}

	if (!resolvedRole && user.email) {
		const { data: employeeByEmail } = await supabase
			.from("employees")
			.select("role")
			.eq("email", user.email)
			.maybeSingle();

		resolvedRole = (employeeByEmail as { role?: string | null } | null)?.role || null;
	}

	if (active) {
		setUserRole(resolvedRole);
	}
}

void loadRole();

return () => {
	active = false;
};
}, []);

const isSafetyUser = userRole === "safety";

return (
<Tabs
screenOptions={{
headerStyle: { backgroundColor: "#ffffff" },
headerTintColor: "#111111",
tabBarStyle: { backgroundColor: "#ffffff" },
tabBarActiveTintColor: "#007aff",
tabBarInactiveTintColor: "#999999",
}}
>
<Tabs.Screen
name="index"
options={{
title: "Dashboard",
headerTitle: "Dashboard",
tabBarIcon: ({ color, size }) => (
<Ionicons name="construct-outline" size={size} color={color} />
),
}}
/>

<Tabs.Screen
name="timesheets"
options={{
title: "Timesheets",
headerTitle: "Timesheets",
tabBarIcon: ({ color, size }) => (
<Ionicons name="time-outline" size={size} color={color} />
),
}}
/>

<Tabs.Screen
name="flha"
options={{
title: isSafetyUser ? "Safety" : "FLHA",
headerTitle: isSafetyUser ? "FLHA Editor" : "Today's FLHA",
tabBarIcon: ({ color, size }) => (
<Ionicons
name={isSafetyUser ? "create-outline" : "shield-checkmark-outline"}
size={size}
color={color}
/>
),
}}
/>

<Tabs.Screen
name="documents"
options={{
title: "Documents",
headerTitle: "Documents",
tabBarIcon: ({ color, size }) => (
<Ionicons name="document-text-outline" size={size} color={color} />
),
}}
/>

<Tabs.Screen
name="profile"
options={{
title: "Profile",
headerTitle: "Profile",
tabBarIcon: ({ color, size }) => (
<Ionicons name="person-outline" size={size} color={color} />
),
}}
/>
</Tabs>
);
}