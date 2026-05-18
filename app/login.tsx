import { router } from "expo-router";
import { useState } from "react";
import {
    Alert,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { ScreenBackground } from "../components/ScreenBackground";
import { supabase } from "../lib/supabase";

const PASSWORD_RESET_REDIRECT_TO = "saveonlabourmobile://set-password";
const PASSWORD_EMAIL_URL =
  process.env.EXPO_PUBLIC_PASSWORD_EMAIL_URL ||
  "https://admin.saveonlabourconcrete.com/api/auth/password-reset";

export default function LoginScreen() {
const [email, setEmail] = useState("");
const [password, setPassword] = useState("");
const [loading, setLoading] = useState(false);

async function handleLogin() {
if (!email || !password) {
Alert.alert("Missing info", "Enter email and password");
return;
}

setLoading(true);

const { error } = await supabase.auth.signInWithPassword({
email,
password,
});

if (!error) {
// Best effort: attach this auth user to their employee row for RLS-backed access.
await supabase.rpc("link_employee_to_auth_user");
}

setLoading(false);

if (error) {
Alert.alert("Login failed", error.message);
return;
}

router.replace("/(tabs)");
}

async function handleForgotPassword() {
const normalizedEmail = email.trim().toLowerCase();

if (!normalizedEmail) {
Alert.alert("Email required", "Enter your email first, then tap Forgot Password.");
return;
}

setLoading(true);

let errorMessage = "";

try {
const response = await fetch(PASSWORD_EMAIL_URL, {
method: "POST",
headers: {
"Content-Type": "application/json",
},
body: JSON.stringify({
email: normalizedEmail,
redirectTo: PASSWORD_RESET_REDIRECT_TO,
}),
});

const data = await response.json().catch(() => ({}));

if (!response.ok) {
errorMessage = data.error || "Could not send password reset email.";
}
} catch (error: any) {
errorMessage = error?.message || "Could not send password reset email.";
}

setLoading(false);

if (errorMessage) {
Alert.alert("Reset failed", errorMessage);
return;
}

Alert.alert(
"Check your email",
"We sent a password reset link. Open it on your phone to set a new password in the app."
);
}

return (
<ScreenBackground position="center">
<View style={[styles.container, { backgroundColor: "transparent" }]}>
<Text style={styles.title}>Worker Login</Text>
<Text style={styles.subtitle}>Sign in to continue</Text>

<TextInput
style={styles.input}
placeholder="Email"
autoCapitalize="none"
keyboardType="email-address"
value={email}
onChangeText={setEmail}
/>

<TextInput
style={styles.input}
placeholder="Password"
secureTextEntry
value={password}
onChangeText={setPassword}
/>

<TouchableOpacity style={styles.linkButton} onPress={handleForgotPassword} disabled={loading}>
<Text style={styles.linkButtonText}>Forgot Password?</Text>
</TouchableOpacity>

<TouchableOpacity style={styles.button} onPress={handleLogin} disabled={loading}>
<Text style={styles.buttonText}>
{loading ? "Signing in..." : "Login"}
</Text>
</TouchableOpacity>
</View>
</ScreenBackground>
);
}

const styles = StyleSheet.create({
container: {
flex: 1,
backgroundColor: "#f7f7f7",
padding: 24,
justifyContent: "center",
},
title: {
fontSize: 28,
fontWeight: "700",
marginBottom: 8,
color: "#111",
},
subtitle: {
fontSize: 16,
color: "#666",
marginBottom: 24,
},
input: {
backgroundColor: "#fff",
borderRadius: 10,
padding: 14,
marginBottom: 12,
borderWidth: 1,
borderColor: "#ddd",
},
button: {
backgroundColor: "#111",
padding: 16,
borderRadius: 10,
alignItems: "center",
marginTop: 10,
},
buttonText: {
color: "#fff",
fontWeight: "700",
fontSize: 16,
},
linkButton: {
alignSelf: "flex-end",
marginTop: -4,
marginBottom: 8,
paddingVertical: 6,
},
linkButtonText: {
color: "#2563eb",
fontWeight: "600",
fontSize: 14,
},
});
