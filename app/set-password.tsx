import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { supabase } from "../lib/supabase";

type ResetParams = {
  access_token?: string;
  refresh_token?: string;
  token_hash?: string;
  type?: string;
  error?: string;
  error_description?: string;
};

function decodeParam(value?: string) {
  if (!value) return "";
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function validatePassword(value: string) {
  return value.length >= 8;
}

function normalizeOtpType(value?: string): "invite" | "recovery" {
  return value === "invite" ? "invite" : "recovery";
}

export default function SetPasswordScreen() {
  const params = useLocalSearchParams<ResetParams>();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  // true once we know the user was NOT invited/reset — blocks the form
  const [noToken, setNoToken] = useState(false);

  const errorFromLink = useMemo(() => {
    const base = decodeParam(params.error_description) || decodeParam(params.error);
    return base;
  }, [params.error, params.error_description]);

  useEffect(() => {
    let mounted = true;

    async function bootstrapRecoverySession() {
      if (errorFromLink) {
        if (mounted) setMessage(errorFromLink);
        return;
      }

      const accessToken = typeof params.access_token === "string" ? params.access_token : "";
      const refreshToken = typeof params.refresh_token === "string" ? params.refresh_token : "";
      const tokenHash = typeof params.token_hash === "string" ? params.token_hash : "";
      const type = typeof params.type === "string" ? params.type : "";

      if (accessToken && refreshToken) {
        const { error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });

        if (error) {
          if (mounted) setMessage(error.message);
          return;
        }

        if (mounted) setReady(true);
        return;
      }

      if (tokenHash) {
        const { error } = await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: normalizeOtpType(type),
        });

        if (error) {
          if (mounted) setMessage(error.message);
          return;
        }

        if (mounted) setReady(true);
        return;
      }

      // No token params at all — this screen requires an invite or reset link.
      if (mounted) setNoToken(true);
    }

    bootstrapRecoverySession();

    return () => {
      mounted = false;
    };
  }, [errorFromLink, params.access_token, params.refresh_token, params.token_hash, params.type]);

  async function handleSetPassword() {
    if (!ready) {
      setMessage("Open the password reset link from your email first.");
      return;
    }

    if (!password || !confirmPassword) {
      setMessage("Enter and confirm your new password.");
      return;
    }

    if (password !== confirmPassword) {
      setMessage("Passwords do not match.");
      return;
    }

    if (!validatePassword(password)) {
      setMessage("Password must be at least 8 characters.");
      return;
    }

    setLoading(true);

    const { error } = await supabase.auth.updateUser({ password });

    setLoading(false);

    if (error) {
      setMessage(error.message);
      return;
    }

    await supabase.rpc("link_employee_to_auth_user");
    Alert.alert("Password updated", "Welcome! Taking you into the app now.");
    router.replace("/(tabs)");
  }

  if (noToken) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>No invite link</Text>
        <Text style={styles.subtitle}>
          This page can only be opened from an invite or password-reset email sent by your admin.
        </Text>
        <TouchableOpacity style={styles.button} onPress={() => router.replace("/login")}>
          <Text style={styles.buttonText}>Back to Login</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Set New Password</Text>
      <Text style={styles.subtitle}>Set your password to activate your account.</Text>

      {!!message && <Text style={styles.message}>{message}</Text>}

      <TextInput
        style={styles.input}
        placeholder="New password"
        secureTextEntry={!showPassword}
        value={password}
        onChangeText={setPassword}
      />

      <TouchableOpacity
        style={styles.toggleButton}
        onPress={() => setShowPassword((prev) => !prev)}
      >
        <Text style={styles.toggleButtonText}>
          {showPassword ? "Hide new password" : "Show new password"}
        </Text>
      </TouchableOpacity>

      <TextInput
        style={styles.input}
        placeholder="Confirm password"
        secureTextEntry={!showConfirmPassword}
        value={confirmPassword}
        onChangeText={setConfirmPassword}
      />

      <TouchableOpacity
        style={styles.toggleButton}
        onPress={() => setShowConfirmPassword((prev) => !prev)}
      >
        <Text style={styles.toggleButtonText}>
          {showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.button} onPress={handleSetPassword} disabled={loading}>
        <Text style={styles.buttonText}>{loading ? "Saving..." : "Update Password"}</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.linkButton} onPress={() => router.replace("/login")}>
        <Text style={styles.linkButtonText}>Back to Login</Text>
      </TouchableOpacity>
    </View>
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
    marginBottom: 20,
  },
  message: {
    marginBottom: 12,
    color: "#b91c1c",
    fontSize: 14,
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
  toggleButton: {
    alignSelf: "flex-start",
    marginTop: -4,
    marginBottom: 8,
    paddingVertical: 6,
  },
  toggleButtonText: {
    color: "#374151",
    fontWeight: "600",
    fontSize: 14,
  },
  linkButton: {
    alignSelf: "center",
    marginTop: 16,
    paddingVertical: 6,
  },
  linkButtonText: {
    color: "#2563eb",
    fontWeight: "600",
    fontSize: 14,
  },
});
