import React, { useState } from "react";
import { View, Text, TouchableOpacity } from "react-native";
import { router } from "expo-router";
import { Screen, Heading, SubText, Button, TextField } from "../../src/components/ui";
import { useTheme } from "../../src/theme/ThemeContext";
import { useAuth } from "../../src/context/AuthContext";

const ROLES = [
  { key: "customer", label: "Customer" },
  { key: "driver", label: "Driver" },
  { key: "mechanic", label: "Mechanic" },
];

export default function Signup() {
  const { colors } = useTheme();
  const { signUp } = useAuth();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [role, setRole] = useState("customer");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const onSignup = async () => {
    if (!fullName || !email || !username || !password) {
      setError("Please fill in all required fields");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await signUp({ fullName, email: email.trim(), username: username.trim(), password, phoneNumber: phone || undefined, role });
      router.replace("/");
    } catch (e: any) {
      setError(e.message || "Sign up failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen scroll>
      <Heading style={{ marginTop: 16 }}>Create your account</Heading>
      <SubText style={{ marginTop: 6, marginBottom: 18 }}>Join Rafeek to get help anywhere in Egypt.</SubText>

      <Text style={{ color: colors.text, marginBottom: 8, fontWeight: "600" }}>I am a</Text>
      <View style={{ flexDirection: "row", gap: 8, marginBottom: 16 }}>
        {ROLES.map((r) => (
          <TouchableOpacity
            key={r.key}
            onPress={() => setRole(r.key)}
            style={{
              flex: 1,
              paddingVertical: 12,
              borderRadius: 12,
              alignItems: "center",
              backgroundColor: role === r.key ? colors.glow2 : colors.card,
              borderWidth: 1,
              borderColor: role === r.key ? colors.glow2 : colors.border,
            }}
          >
            <Text style={{ color: role === r.key ? colors.onPrimary : colors.text, fontWeight: "700" }}>{r.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <TextField label="Full name" value={fullName} onChangeText={setFullName} placeholder="Ahmed Ali" autoCapitalize="words" />
      <TextField label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" />
      <TextField label="Username" value={username} onChangeText={setUsername} placeholder="ahmedali" />
      <TextField label="Phone number" value={phone} onChangeText={setPhone} placeholder="+2010..." keyboardType="phone-pad" />
      <TextField label="Password" value={password} onChangeText={setPassword} placeholder="At least 8 characters" secure />
      <TextField label="Confirm password" value={confirm} onChangeText={setConfirm} placeholder="Repeat password" secure />

      {error ? <Text style={{ color: colors.danger, marginBottom: 10 }}>{error}</Text> : null}

      <Button title="Sign Up" onPress={onSignup} loading={loading} />
      <View style={{ height: 12 }} />
      <Button title="I already have an account" variant="ghost" onPress={() => router.replace("/(auth)/login")} />
    </Screen>
  );
}