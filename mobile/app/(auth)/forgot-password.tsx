import React, { useState } from "react";
import { View, Text } from "react-native";
import { router } from "expo-router";
import { Screen, Heading, SubText, Button, TextField } from "../../src/components/ui";
import { useTheme } from "../../src/theme/ThemeContext";
import { api } from "../../src/api/client";

export default function ForgotPassword() {
  const { colors } = useTheme();
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const sendCode = async () => {
    if (!email) return setError("Enter your email");
    setLoading(true);
    setError("");
    try {
      await api.post("/auth/forgot-password", { email: email.trim() }, false);
      setInfo("If that email exists, a 6-digit code was sent. Check your inbox (or the server log in dev).");
      setStep(2);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const verify = async () => {
    if (code.length !== 6) return setError("Enter the 6-digit code");
    setLoading(true);
    setError("");
    try {
      const res = await api.post("/auth/verify-otp", { email: email.trim(), code }, false);
      setResetToken(res.resetToken);
      setStep(3);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const reset = async () => {
    if (newPassword.length < 8) return setError("Password must be at least 8 characters");
    if (newPassword !== confirm) return setError("Passwords do not match");
    setLoading(true);
    setError("");
    try {
      await api.post("/auth/reset-password", { resetToken, newPassword }, false);
      router.replace("/(auth)/login");
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen scroll>
      <Heading style={{ marginTop: 16 }}>Reset password</Heading>
      <SubText style={{ marginTop: 6, marginBottom: 18 }}>
        {step === 1 ? "Enter your email and we will send a verification code." : step === 2 ? "Enter the 6-digit code we sent you." : "Choose a new password."}
      </SubText>

      {step === 1 ? (
        <>
          <TextField label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" />
          <Button title="Send code" onPress={sendCode} loading={loading} />
        </>
      ) : null}

      {step === 2 ? (
        <>
          <TextField label="Verification code" value={code} onChangeText={setCode} placeholder="123456" keyboardType="number-pad" />
          <Button title="Verify code" onPress={verify} loading={loading} />
          <View style={{ height: 10 }} />
          <Button title="Resend code" variant="ghost" onPress={sendCode} />
        </>
      ) : null}

      {step === 3 ? (
        <>
          <TextField label="New password" value={newPassword} onChangeText={setNewPassword} placeholder="At least 8 characters" secure />
          <TextField label="Confirm new password" value={confirm} onChangeText={setConfirm} placeholder="Repeat password" secure />
          <Button title="Update password" onPress={reset} loading={loading} />
        </>
      ) : null}

      {info ? <Text style={{ color: colors.glow2, marginTop: 12 }}>{info}</Text> : null}
      {error ? <Text style={{ color: colors.danger, marginTop: 12 }}>{error}</Text> : null}

      <Button title="Back to login" variant="ghost" style={{ marginTop: 16 }} onPress={() => router.replace("/(auth)/login")} />
    </Screen>
  );
}