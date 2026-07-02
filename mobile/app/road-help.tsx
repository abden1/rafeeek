import React, { useCallback, useState } from "react";
import { View, Text, ScrollView, TouchableOpacity, RefreshControl } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Card, Pill, Button, TextField } from "../src/components/ui";
import { useTheme } from "../src/theme/ThemeContext";
import { api } from "../src/api/client";
import { getCurrentLocation, describeCoords, Coords } from "../src/lib/location";
import { notify } from "../src/lib/dialog";

export default function RoadHelpHub() {
  const { colors } = useTheme();
  const [coords, setCoords] = useState<Coords | null>(null);
  const [note, setNote] = useState("");
  const [nearby, setNearby] = useState<any[]>([]);
  const [mine, setMine] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    let c = coords;
    if (!c) {
      try { c = await getCurrentLocation(); setCoords(c); } catch {}
    }
    try { setMine(await api.get("/road-help/mine")); } catch {}
    if (c) {
      try { setNearby(await api.get("/road-help/nearby?lat=" + c.latitude + "&lng=" + c.longitude)); } catch {}
    }
  }, [coords]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const ask = async () => {
    setBusy(true);
    try {
      const c = coords || (await getCurrentLocation());
      setCoords(c);
      const address = await describeCoords(c);
      await api.post("/road-help", { latitude: c.latitude, longitude: c.longitude, address, note: note || undefined });
      setNote("");
      await load();
      notify("Request posted", "Drivers near you can now see your request and offer help.");
    } catch (e: any) {
      notify("Could not post request", e.message);
    } finally {
      setBusy(false);
    }
  };

  const offer = async (id: string) => {
    try { await api.patch("/road-help/" + id + "/offer"); await load(); notify("Thank you!", "The driver has been notified that you are coming to help."); } catch (e: any) { notify("Error", e.message); }
  };
  const complete = async (id: string) => { try { await api.patch("/road-help/" + id + "/complete"); await load(); } catch (e: any) { notify("Error", e.message); } };
  const cancel = async (id: string) => { try { await api.patch("/road-help/" + id + "/cancel"); await load(); } catch (e: any) { notify("Error", e.message); } };

  const activeMine = mine.filter((m) => !["completed", "cancelled"].includes(m.orderStatus));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <View style={{ flexDirection: "row", alignItems: "center", padding: 16, gap: 12 }}>
        <TouchableOpacity onPress={() => router.back()}><Ionicons name="chevron-back" size={26} color={colors.text} /></TouchableOpacity>
        <Ionicons name="people" size={20} color={colors.glow2} />
        <Text style={{ color: colors.text, fontWeight: "800", fontSize: 18 }}>Road Help Hub</Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 0 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.glow2} />}>
        <Card style={{ marginBottom: 18 }}>
          <Text style={{ color: colors.text, fontWeight: "800", fontSize: 16, marginBottom: 6 }}>Need a hand?</Text>
          <Text style={{ color: colors.muted, marginBottom: 10 }}>Post a request and nearby drivers can come help (jump start, fuel, tire, directions).</Text>
          <TextField value={note} onChangeText={setNote} placeholder="What do you need? (optional)" multiline />
          <Button title="Ask for road help" icon="hand-left" loading={busy} onPress={ask} />
        </Card>

        {activeMine.length > 0 ? (
          <>
            <Text style={{ color: colors.text, fontWeight: "800", fontSize: 16, marginBottom: 8 }}>Your requests</Text>
            {activeMine.map((m) => (
              <Card key={m.id} style={{ marginBottom: 10 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <Text style={{ color: colors.text, fontWeight: "700" }}>{m.notes || "Road help"}</Text>
                  <Pill label={m.orderStatus} />
                </View>
                {m.employee ? <Text style={{ color: colors.muted, marginTop: 4 }}>{m.employee.fullName?.split(" ")[0]} is helping you</Text> : <Text style={{ color: colors.muted, marginTop: 4 }}>Waiting for a neighbor to respond...</Text>}
                <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
                  {m.orderStatus === "accepted" ? <Button title="Mark resolved" style={{ flex: 1 }} onPress={() => complete(m.id)} /> : null}
                  {m.orderStatus === "searching" ? <Button title="Cancel" variant="outline" style={{ flex: 1 }} onPress={() => cancel(m.id)} /> : null}
                </View>
              </Card>
            ))}
          </>
        ) : null}

        <Text style={{ color: colors.text, fontWeight: "800", fontSize: 16, marginTop: 8, marginBottom: 8 }}>People near you who need help</Text>
        {nearby.length === 0 ? <Card><Text style={{ color: colors.muted }}>No one nearby needs help right now.</Text></Card> : null}
        {nearby.map((r) => (
          <Card key={r.id} style={{ marginBottom: 10 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={{ color: colors.text, fontWeight: "700" }}>{r.requester}</Text>
              <Pill label={r.distanceKm + " km"} />
            </View>
            <Text style={{ color: colors.muted, marginTop: 4 }}>{r.note || "Needs road assistance"}</Text>
            {r.address ? <Text style={{ color: colors.muted, fontSize: 12, marginTop: 2 }} numberOfLines={1}>{r.address}</Text> : null}
            <Button title="Offer help" icon="hand-right" style={{ marginTop: 10 }} onPress={() => offer(r.id)} />
          </Card>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}