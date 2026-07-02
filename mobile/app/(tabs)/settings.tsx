import React, { useEffect, useState } from "react";
import { View, Text, ScrollView, Switch, TouchableOpacity, Alert } from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Card, Button, TextField, Divider } from "../../src/components/ui";
import { useTheme } from "../../src/theme/ThemeContext";
import { useAuth } from "../../src/context/AuthContext";
import { api } from "../../src/api/client";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 12 }}>
      <Text style={{ color: colors.text, fontSize: 15 }}>{label}</Text>
      {children}
    </View>
  );
}

export default function Settings() {
  const { colors, mode, setMode } = useTheme();
  const { user, signOut } = useAuth();
  const [prefs, setPrefs] = useState<any>({ language: "ar", pushEnabled: true, emailEnabled: true, smsEnabled: false, locationSharing: true });
  const [changing, setChanging] = useState(false);
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");

  useEffect(() => {
    api.get("/settings").then(setPrefs).catch(() => {});
  }, []);

  const update = async (patch: any) => {
    setPrefs((p: any) => ({ ...p, ...patch }));
    try { await api.patch("/settings", patch); } catch {}
  };

  const changePassword = async () => {
    if (newPw.length < 8) return Alert.alert("Weak password", "Use at least 8 characters.");
    try {
      await api.patch("/me/password", { currentPassword: currentPw, newPassword: newPw });
      setChanging(false); setCurrentPw(""); setNewPw("");
      Alert.alert("Done", "Password changed.");
    } catch (e: any) {
      Alert.alert("Error", e.message);
    }
  };

  const ThemeBtn = ({ value, label }: { value: any; label: string }) => (
    <TouchableOpacity
      onPress={() => setMode(value)}
      style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: mode === value ? colors.glow2 : colors.card, borderWidth: 1, borderColor: colors.border }}
    >
      <Text style={{ color: mode === value ? colors.onPrimary : colors.text, fontWeight: "600" }}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
        <Text style={{ color: colors.text, fontSize: 22, fontWeight: "800", marginBottom: 16 }}>Settings</Text>

        <Text style={{ color: colors.muted, fontWeight: "700", marginBottom: 8 }}>APPEARANCE</Text>
        <Card style={{ marginBottom: 16 }}>
          <Text style={{ color: colors.text, marginBottom: 10 }}>Theme</Text>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <ThemeBtn value="light" label="Light" />
            <ThemeBtn value="dark" label="Dark" />
            <ThemeBtn value="system" label="System" />
          </View>
        </Card>

        <Text style={{ color: colors.muted, fontWeight: "700", marginBottom: 8 }}>LANGUAGE</Text>
        <Card style={{ marginBottom: 16 }}>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TouchableOpacity onPress={() => update({ language: "ar" })} style={{ flex: 1, padding: 12, borderRadius: 12, alignItems: "center", backgroundColor: prefs.language === "ar" ? colors.glow2 : colors.cardAlt }}>
              <Text style={{ color: prefs.language === "ar" ? colors.onPrimary : colors.text, fontWeight: "700" }}>العربية</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => update({ language: "en" })} style={{ flex: 1, padding: 12, borderRadius: 12, alignItems: "center", backgroundColor: prefs.language === "en" ? colors.glow2 : colors.cardAlt }}>
              <Text style={{ color: prefs.language === "en" ? colors.onPrimary : colors.text, fontWeight: "700" }}>English</Text>
            </TouchableOpacity>
          </View>
        </Card>

        <Text style={{ color: colors.muted, fontWeight: "700", marginBottom: 8 }}>NOTIFICATIONS</Text>
        <Card style={{ marginBottom: 16 }}>
          <Row label="Push notifications"><Switch value={!!prefs.pushEnabled} onValueChange={(v) => update({ pushEnabled: v })} trackColor={{ true: colors.glow2 }} /></Row>
          <Divider />
          <Row label="Email notifications"><Switch value={!!prefs.emailEnabled} onValueChange={(v) => update({ emailEnabled: v })} trackColor={{ true: colors.glow2 }} /></Row>
          <Divider />
          <Row label="SMS notifications"><Switch value={!!prefs.smsEnabled} onValueChange={(v) => update({ smsEnabled: v })} trackColor={{ true: colors.glow2 }} /></Row>
          <Divider />
          <Row label="Location sharing"><Switch value={!!prefs.locationSharing} onValueChange={(v) => update({ locationSharing: v })} trackColor={{ true: colors.glow2 }} /></Row>
        </Card>

        <Text style={{ color: colors.muted, fontWeight: "700", marginBottom: 8 }}>PLAN</Text>
        <Card style={{ marginBottom: 16 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <View>
              <Text style={{ color: colors.text, fontWeight: "700" }}>{user?.plan === "pro" ? "Rafeek Pro" : "Free plan"}</Text>
              <Text style={{ color: colors.muted, fontSize: 12 }}>{user?.plan === "pro" ? "AI assistant unlocked" : "Upgrade for the AI mechanic"}</Text>
            </View>
            {user?.plan !== "pro" ? <Button title="Upgrade" onPress={() => router.push("/(tabs)/chat")} style={{ paddingHorizontal: 18 }} /> : null}
          </View>
        </Card>

        <Text style={{ color: colors.muted, fontWeight: "700", marginBottom: 8 }}>ACCOUNT</Text>
        <Card style={{ marginBottom: 16 }}>
          {!changing ? (
            <TouchableOpacity onPress={() => setChanging(true)}>
              <Row label="Change password"><Ionicons name="chevron-forward" size={18} color={colors.muted} /></Row>
            </TouchableOpacity>
          ) : (
            <View>
              <TextField label="Current password" value={currentPw} onChangeText={setCurrentPw} secure />
              <TextField label="New password" value={newPw} onChangeText={setNewPw} secure />
              <Button title="Save password" onPress={changePassword} />
              <Button title="Cancel" variant="ghost" style={{ marginTop: 8 }} onPress={() => setChanging(false)} />
            </View>
          )}
        </Card>

        <Button title="Log out" variant="danger" onPress={async () => { await signOut(); router.replace("/(auth)/login"); }} />
      </ScrollView>
    </SafeAreaView>
  );
}