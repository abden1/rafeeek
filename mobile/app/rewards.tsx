import React, { useCallback, useState } from "react";
import { View, Text, ScrollView, RefreshControl } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { TouchableOpacity } from "react-native";
import { Card, Pill, Button, Divider } from "../src/components/ui";
import { useTheme } from "../src/theme/ThemeContext";
import { api } from "../src/api/client";
import { confirmAction, notify } from "../src/lib/dialog";

export default function Rewards() {
  const { colors } = useTheme();
  const [balance, setBalance] = useState(0);
  const [rewards, setRewards] = useState<any[]>([]);
  const [ledger, setLedger] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try { const b = await api.get("/points/balance"); setBalance(b.currentBalance ?? 0); } catch {}
    try { setRewards(await api.get("/rewards")); } catch {}
    try { setLedger(await api.get("/points/ledger")); } catch {}
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const redeem = (item: any) => {
    if (balance < item.pointsCost) {
      notify("Not enough credits", "You need " + item.pointsCost + " credits for this reward. You have " + balance + ".");
      return;
    }
    confirmAction("Redeem reward", "Spend " + item.pointsCost + " credits on \"" + item.nameEn + "\"?", async () => {
      try {
        const r = await api.post("/rewards/" + item.id + "/redeem");
        await load();
        notify("Redeemed!", "Your voucher code: " + r.voucherCode + "\nShow it at checkout to use your reward.");
      } catch (e: any) {
        notify("Error", e.message);
      }
    }, "Redeem");
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <View style={{ flexDirection: "row", alignItems: "center", padding: 16, gap: 12 }}>
        <TouchableOpacity onPress={() => router.back()}><Ionicons name="chevron-back" size={26} color={colors.text} /></TouchableOpacity>
        <Ionicons name="gift" size={20} color={colors.glow2} />
        <Text style={{ color: colors.text, fontWeight: "800", fontSize: 18 }}>Rewards Market</Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 0 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.glow2} />}>
        <Card style={{ marginBottom: 18, backgroundColor: colors.cardAlt }}>
          <Text style={{ color: colors.muted }}>Your credits</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 4 }}>
            <Ionicons name="star" size={26} color={colors.glow2} />
            <Text style={{ color: colors.text, fontSize: 32, fontWeight: "900" }}>{balance}</Text>
          </View>
          <Text style={{ color: colors.muted, marginTop: 6, fontSize: 12 }}>You earn credits by helping other drivers in the Road Help hub. Spend them at partner car parts shops and mechanic workshops.</Text>
        </Card>

        <Text style={{ color: colors.text, fontWeight: "800", fontSize: 18, marginBottom: 4 }}>Spend at parts shops and mechanics</Text>
        {rewards.length === 0 ? <Card><Text style={{ color: colors.muted }}>No rewards available right now.</Text></Card> : null}
        {rewards.map((item) => {
          const affordable = balance >= item.pointsCost;
          return (
            <Card key={item.id} style={{ marginBottom: 12 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text style={{ color: colors.text, fontWeight: "700" }}>{item.nameEn}</Text>
                  {item.description ? <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }}>{item.description}</Text> : null}
                  <Pill label={item.pointsCost + " credits"} color={affordable ? colors.glow2 : colors.muted} />
                </View>
                <Button title="Redeem" variant={affordable ? "primary" : "outline"} onPress={() => redeem(item)} style={{ paddingHorizontal: 18 }} />
              </View>
            </Card>
          );
        })}

        <Text style={{ color: colors.text, fontWeight: "800", fontSize: 18, marginTop: 14, marginBottom: 10 }}>Recent activity</Text>
        {ledger.length === 0 ? <Text style={{ color: colors.muted }}>No activity yet.</Text> : null}
        {ledger.slice(0, 15).map((e) => (
          <View key={e.id} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 10, borderBottomWidth: 1, borderColor: colors.border }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text }}>{e.reason || e.transactionType}</Text>
              <Text style={{ color: colors.muted, fontSize: 11 }}>{new Date(e.createdAt).toLocaleDateString()}</Text>
            </View>
            <Text style={{ color: e.points >= 0 ? colors.glow2 : colors.danger, fontWeight: "800" }}>{e.points >= 0 ? "+" : ""}{e.points}</Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}