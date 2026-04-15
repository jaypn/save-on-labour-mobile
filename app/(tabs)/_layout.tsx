import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";

export default function TabLayout() {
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
<Ionicons name="home-outline" size={size} color={color} />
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
title: "FLHA",
headerTitle: "Today's FLHA",
tabBarIcon: ({ color, size }) => (
<Ionicons name="shield-checkmark-outline" size={size} color={color} />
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