import React, { useCallback, useState } from "react";
import { View, Text, ScrollView, Image, Alert, TouchableOpacity } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Card, Pill, Button } from "../../src/components/ui";
import { useTheme } from "../../src/theme/ThemeContext";
import { useAuth } from "../../src/context/AuthContext";
import { api } from "../../src/api/client";

export default function AdminKyc() {
  const { colors } = useTheme();
  const { signOut } = useAuth();
  const [pending, setPending] = useState<any[]>([]);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setPending(await api.get("/kyc/pending")); } catch (e: any) { Alert.alert("Error", e.message); }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const review = async (id: string, decision: "approved" | "rejected") => {
    setBusy(id);
    try {
      await api.post("/kyc/review/" + id, { decision, reason: decision === "rejected" ? "Documents need to be clearer" : undefined });
      await load();
    } catch (e: any) {
      Alert.alert("Error", e.message);
    } finally {
      setBusy(null);
    }
  };

  const confirmReject = (id: string) => {
    Alert.alert("Reject submission", "Mark this KYC as rejected?", [
      { text: "Cancel", style: "cancel" },
      { text: "Reject", style: "destructive", onPress: () => review(id, "rejected") },
    ]);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 20 }}>
        <Text style={{ color: colors.text, fontSize: 22, fontWeight: "800" }}>KYC Review</Text>
        <TouchableOpacity onPress={async () => { await signOut(); router.replace("/(auth)/login"); }}><Ionicons name="log-out-outline" size={24} color={colors.danger} /></TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 0 }}>
        {pending.length === 0 ? <Text style={{ color: colors.muted, textAlign: "center", marginTop: 40 }}>No pending submissions.</Text> : null}
        {pending.map((s) => (
          <Card key={s.id} style={{ marginBottom: 16 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
              <View>
                <Text style={{ color: colors.text, fontWeight: "800", fontSize: 16 }}>{s.user?.fullName}</Text>
                <Text style={{ color: colors.muted }}>{s.user?.email}</Text>
              </View>
              <Pill label={s.userType} />
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }}>
              {(s.documents || []).map((d: any) => (
                <View key={d.id} style={{ marginRight: 10, alignItems: "center" }}>
                  <Image source={{ uri: d.fileUrl }} style={{ width: 90, height: 90, borderRadius: 8, backgroundColor: colors.cardAlt }} />
                  <Text style={{ color: colors.muted, fontSize: 10, marginTop: 4, width: 90, textAlign: "center" }} numberOfLines={1}>{d.documentType}</Text>
                </View>
              ))}
            </ScrollView>

            <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
              <Button title="Approve" style={{ flex: 1 }} loading={busy === s.id} onPress={() => review(s.id, "approved")} />
              <Button title="Reject" variant="outline" style={{ flex: 1 }} onPress={() => confirmReject(s.id)} />
            </View>
          </Card>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}