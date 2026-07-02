import React, { useCallback, useState } from "react";
import { View, Text, FlatList, TouchableOpacity, Alert, Linking } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Card, Button } from "../../src/components/ui";
import { useTheme } from "../../src/theme/ThemeContext";
import { useAuth } from "../../src/context/AuthContext";
import { api } from "../../src/api/client";

export default function ChatList() {
  const { colors } = useTheme();
  const { user, refreshUser } = useAuth();
  const [conversations, setConversations] = useState<any[]>([]);
  const [isPro, setIsPro] = useState<boolean>(user?.plan === "pro");

  const load = useCallback(async () => {
    try {
      const plan = await api.get("/payments/plan");
      setIsPro(plan.isPro);
      if (plan.isPro) {
        const list = await api.get("/ai/conversations");
        setConversations(list);
      }
    } catch {}
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const upgrade = async () => {
    try {
      const res = await api.post("/payments/checkout");
      if (res.url) Linking.openURL(res.url);
    } catch {
      Alert.alert("Stripe not configured", "Set your Stripe keys on the server, or use Activate Pro (dev) to test now.");
    }
  };

  const devPro = async () => {
    try {
      await api.post("/payments/dev/grant-pro");
      await refreshUser();
      await load();
      Alert.alert("Pro activated", "The AI mechanic assistant is now unlocked.");
    } catch (e: any) {
      Alert.alert("Error", e.message);
    }
  };

  if (!isPro) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
        <View style={{ flex: 1, padding: 24, justifyContent: "center" }}>
          <View style={{ alignItems: "center", marginBottom: 20 }}>
            <Ionicons name="sparkles" size={56} color={colors.glow2} />
            <Text style={{ color: colors.text, fontSize: 24, fontWeight: "800", marginTop: 12 }}>Rafeek Pro</Text>
            <Text style={{ color: colors.muted, textAlign: "center", marginTop: 8 }}>
              Unlock the AI mechanic assistant. Describe your car problem, send photos, and get instant safe guidance before you book.
            </Text>
          </View>
          <Card style={{ marginBottom: 16 }}>
            <Text style={{ color: colors.text, fontWeight: "700", fontSize: 18 }}>10 USD / month</Text>
            <Text style={{ color: colors.muted, marginTop: 6 }}>AI diagnosis, photo analysis, priority guidance, and smart service recommendations.</Text>
          </Card>
          <Button title="Subscribe with Stripe" onPress={upgrade} />
          <Button title="Activate Pro (dev)" variant="outline" style={{ marginTop: 10 }} onPress={devPro} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 20 }}>
        <Text style={{ color: colors.text, fontSize: 22, fontWeight: "800" }}>AI Mechanic</Text>
        <TouchableOpacity onPress={() => router.push("/chat/new")} style={{ backgroundColor: colors.glow2, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 999, flexDirection: "row", gap: 6, alignItems: "center" }}>
          <Ionicons name="add" size={18} color={colors.onPrimary} />
          <Text style={{ color: colors.onPrimary, fontWeight: "700" }}>New chat</Text>
        </TouchableOpacity>
      </View>
      <FlatList
        data={conversations}
        keyExtractor={(c) => c.id}
        contentContainerStyle={{ padding: 20, paddingTop: 0 }}
        ListEmptyComponent={<Text style={{ color: colors.muted, textAlign: "center", marginTop: 40 }}>No conversations yet. Start a new chat.</Text>}
        renderItem={({ item }) => (
          <Card style={{ marginBottom: 10 }} onPress={() => router.push("/chat/" + item.id)}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
              <Ionicons name="chatbubble-ellipses" size={22} color={colors.glow2} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: "700" }} numberOfLines={1}>{item.title}</Text>
                <Text style={{ color: colors.muted, fontSize: 12 }}>{item._count?.messages || 0} messages</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </View>
          </Card>
        )}
      />
    </SafeAreaView>
  );
}