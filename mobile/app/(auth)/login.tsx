import React, { useEffect, useState } from "react";
import { View, Text, Alert, Platform, Image } from "react-native";
import { Link, router } from "expo-router";
import Constants from "expo-constants";
import { maybeCompleteAuthSession } from "expo-web-browser";
import { useIdTokenAuthRequest } from "expo-auth-session/providers/google";
import { signInAsync, AppleAuthenticationScope } from "expo-apple-authentication";
import { Screen, Heading, SubText, Button, TextField } from "../../src/components/ui";
import { useTheme } from "../../src/theme/ThemeContext";
import { useAuth } from "../../src/context/AuthContext";

maybeCompleteAuthSession();

const extra = (Constants.expoConfig?.extra as any) || {};

const googleConfigured =
  Platform.OS === "web"
    ? !!extra.googleWebClientId
    : !!(extra.googleIosClientId || extra.googleAndroidClientId || extra.googleWebClientId);

function GoogleButton({ onToken }: { onToken: (idToken: string) => void }) {
  const [request, response, promptAsync] = useIdTokenAuthRequest({
    clientId: extra.googleWebClientId || undefined,
    iosClientId: extra.googleIosClientId || undefined,
    androidClientId: extra.googleAndroidClientId || undefined,
  });

  useEffect(() => {
    if (response?.type === "success") {
      const idToken = (response.params && response.params.id_token) || (response.authentication && response.authentication.idToken);
      if (idToken) onToken(idToken);
    }
  }, [response]);

  return <Button title="Continue with Google" variant="ghost" icon="logo-google" disabled={!request} onPress={() => promptAsync()} />;
}

export default function Login() {
  const { colors } = useTheme();
  const { signIn, oauthLogin } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSocial = async (fn: () => Promise<void>) => {
    setError("");
    try {
      await fn();
      router.replace("/");
    } catch (e: any) {
      setError(e.message || "Sign-in failed");
    }
  };

  const onLogin = async () => {
    if (!identifier || !password) {
      setError("Enter your email/username and password");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await signIn(identifier.trim(), password);
      router.replace("/");
    } catch (e: any) {
      setError(e.message || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  const onApple = async () => {
    try {
      const cred = await signInAsync({
        requestedScopes: [AppleAuthenticationScope.FULL_NAME, AppleAuthenticationScope.EMAIL],
      });
      const fullName = cred.fullName ? [cred.fullName.givenName, cred.fullName.familyName].filter(Boolean).join(" ") : undefined;
      if (cred.identityToken) await handleSocial(() => oauthLogin("apple", { identityToken: cred.identityToken as string, fullName }));
    } catch (e: any) {
      if (e.code !== "ERR_REQUEST_CANCELED") setError(e.message || "Apple sign-in failed");
    }
  };

  return (
    <Screen scroll>
      <View style={{ alignItems: "center", marginTop: 30, marginBottom: 24 }}>
        <Image source={require("../../assets/logo.png")} style={{ width: 120, height: 120, resizeMode: "contain" }} />
        <Heading style={{ marginTop: 4 }}>Welcome back</Heading>
        <SubText style={{ marginTop: 6, textAlign: "center" }}>Sign in to request help, track providers, and stay safe on the road.</SubText>
      </View>

      <TextField label="Email or username" value={identifier} onChangeText={setIdentifier} placeholder="you@example.com" keyboardType="email-address" />
      <TextField label="Password" value={password} onChangeText={setPassword} placeholder="Your password" secure />

      {error ? <Text style={{ color: colors.danger, marginBottom: 10 }}>{error}</Text> : null}

      <Link href="/(auth)/forgot-password" style={{ alignSelf: "flex-end", marginBottom: 16 }}>
        <Text style={{ color: colors.glow2, fontWeight: "600" }}>Forgot password?</Text>
      </Link>

      <Button title="Login" onPress={onLogin} loading={loading} />
      <View style={{ height: 12 }} />
      <Button title="Sign Up" variant="outline" onPress={() => router.push("/(auth)/signup")} />

      <View style={{ flexDirection: "row", alignItems: "center", marginVertical: 20 }}>
        <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
        <Text style={{ marginHorizontal: 10, color: colors.muted }}>or</Text>
        <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
      </View>

      {googleConfigured ? (
        <GoogleButton onToken={(t) => handleSocial(() => oauthLogin("google", { idToken: t }))} />
      ) : (
        <Button
          title="Continue with Google"
          variant="ghost"
          icon="logo-google"
          onPress={() => Alert.alert("Not configured", "Add your Google client IDs in mobile/app.json under extra to enable Google sign-in.")}
        />
      )}

      {Platform.OS === "ios" ? (
        <>
          <View style={{ height: 10 }} />
          <Button title="Continue with Apple" variant="ghost" icon="logo-apple" onPress={onApple} />
        </>
      ) : null}
    </Screen>
  );
}