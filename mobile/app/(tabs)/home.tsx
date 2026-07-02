import React, { useCallback, useEffect, useState } from "react";
import { View, Text, ScrollView, TouchableOpacity, Alert, RefreshControl } from "react-native";
import MapView, { Marker } from "../../src/components/Map";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { Card, Pill, Button } from "../../src/components/ui";
import { useTheme } from "../../src/theme/ThemeContext";
import { useAuth } from "../../src/context/AuthContext";
import { api } from "../../src/api/client";
import { confirmAction, notify } from "../../src/lib/dialog";
import { getSocket } from "../../src/lib/socket";
import { getCurrentLocation, watchLocation, Coords } from "../../src/lib/location";

const ACTIONS = [
  { key: "tow", label: "Tow & Repair", icon: "car-sport", category: "tow" },
  { key: "road_help", label: "Road Help", icon: "build", category: "road_help" },
];

export default function Home() {
  const { colors } = useTheme();
  const { user, isEmployee, refreshUser } = useAuth();
  const [coords, setCoords] = useState<Coords | null>(null);
  const [nearby, setNearby] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [incoming, setIncoming] = useState<any[]>([]);
  const [online, setOnline] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadCustomer = useCallback(async (c: Coords) => {
    try {
      const list = await api.get("/location/nearby?lat=" + c.latitude + "&lng=" + c.longitude + "&radiusKm=10");
      setNearby(list);
    } catch {}
    try {
      const mine = await api.get("/orders/mine");
      setOrders(mine);
    } catch {}
  }, []);

  const loadEmployee = useCallback(async () => {
    try {
      const inc = await api.get("/orders/incoming");
      setIncoming(inc);
    } catch {}
    try {
      const mine = await api.get("/orders/mine");
      setOrders(mine);
    } catch {}
  }, []);

  const load = useCallback(async () => {
    try {
      const c = await getCurrentLocation();
      setCoords(c);
      await api.post("/location/update", { latitude: c.latitude, longitude: c.longitude });
      if (isEmployee) await loadEmployee();
      else await loadCustomer(c);
    } catch {
      if (isEmployee) await loadEmployee();
    }
    await refreshUser();
  }, [isEmployee, loadCustomer, loadEmployee, refreshUser]);

  useEffect(() => {
    setOnline(!!(user as any)?.isOnline);
    load();
    let geoSub: { remove: () => void } | null = null;
    watchLocation((c) => setCoords(c)).then((s) => { geoSub = s; });
    const socket = getSocket();
    const onNew = () => loadEmployee();
    if (socket) {
      socket.on("order:new", onNew);
      socket.on("sos:new", onNew);
    }
    return () => {
      if (geoSub) geoSub.remove();
      if (socket) {
        socket.off("order:new", onNew);
        socket.off("sos:new", onNew);
      }
    };
  }, []);

  const toggleOnline = async (val: boolean) => {
    setOnline(val);
    try {
      if (val && coords) await api.post("/location/update", { latitude: coords.latitude, longitude: coords.longitude });
      await api.patch("/me/online", { isOnline: val });
      if (val) await loadEmployee();
    } catch (e: any) {
      Alert.alert("Error", e.message);
      setOnline(!val);
    }
  };

  const triggerSos = () => {
    confirmAction(
      "Send SOS",
      "This dispatches the nearest tow truck and alerts your emergency contacts. Use only in a real emergency.",
      async () => {
        try {
          const c = await getCurrentLocation();
          const res = await api.post("/sos/trigger", { latitude: c.latitude, longitude: c.longitude });
          router.push("/order/" + res.orderId);
        } catch (e: any) {
          notify("SOS failed", e.message);
        }
      },
      "Send SOS",
    );
  };

  const accept = async (id: string, isSos: boolean) => {
    try {
      await api.patch((isSos ? "/sos/" : "/orders/") + id + "/accept");
      router.push("/order/" + id);
    } catch (e: any) {
      Alert.alert("Could not accept", e.message);
      loadEmployee();
    }
  };

  const activeOrders = orders.filter((o) => !["completed", "cancelled", "expired"].includes(o.orderStatus));
  const points = user?.pointsBalance?.currentBalance ?? 0;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 100 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.glow2} />}
      >
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <View>
            <Text style={{ color: colors.muted }}>Hello,</Text>
            <Text style={{ color: colors.text, fontSize: 22, fontWeight: "800" }}>{user?.fullName?.split(" ")[0] || "there"}</Text>
          </View>
          <TouchableOpacity onPress={() => router.push("/rewards")} style={{ flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.glow1 + "33", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 }}>
            <Ionicons name="star" size={16} color={colors.glow2} />
            <Text style={{ color: colors.glow2, fontWeight: "800" }}>{points} pts</Text>
            <Ionicons name="chevron-forward" size={14} color={colors.glow2} />
          </TouchableOpacity>
        </View>

        {user?.kycStatus !== "approved" ? (
          <Card style={{ marginTop: 16, borderColor: colors.glow2 }}>
            <Text style={{ color: colors.text, fontWeight: "700" }}>KYC {user?.kycStatus === "pending" ? "under review" : "required"}</Text>
            <Text style={{ color: colors.muted, marginTop: 4 }}>
              {user?.kycStatus === "pending" ? "We are reviewing your documents." : "Verify your identity to unlock all features."}
            </Text>
            {user?.kycStatus !== "pending" ? <Button title="Complete KYC" style={{ marginTop: 10 }} onPress={() => router.push("/(onboarding)/kyc")} /> : null}
          </Card>
        ) : null}

        {isEmployee ? (
          <>
            <Card style={{ marginTop: 16 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <View>
                  <Text style={{ color: colors.text, fontWeight: "800", fontSize: 16 }}>{online ? "You are online" : "You are offline"}</Text>
                  <Text style={{ color: colors.muted, marginTop: 2 }}>{online ? "Receiving requests nearby" : "Go online to receive requests"}</Text>
                </View>
                <TouchableOpacity
                  onPress={() => toggleOnline(!online)}
                  style={{ width: 56, height: 32, borderRadius: 999, backgroundColor: online ? colors.glow2 : colors.border, padding: 3, justifyContent: "center" }}
                >
                  <View style={{ width: 26, height: 26, borderRadius: 999, backgroundColor: "#fff", alignSelf: online ? "flex-end" : "flex-start" }} />
                </TouchableOpacity>
              </View>
            </Card>

            <View style={{ flexDirection: "row", gap: 12, marginTop: 12 }}>
              <Card style={{ flex: 1 }}>
                <Text style={{ color: colors.muted }}>Active</Text>
                <Text style={{ color: colors.text, fontSize: 24, fontWeight: "800" }}>{activeOrders.length}</Text>
              </Card>
              <Card style={{ flex: 1 }}>
                <Text style={{ color: colors.muted }}>Completed</Text>
                <Text style={{ color: colors.text, fontSize: 24, fontWeight: "800" }}>{orders.filter((o) => o.orderStatus === "completed").length}</Text>
              </Card>
            </View>

            <Text style={{ color: colors.text, fontWeight: "800", fontSize: 18, marginTop: 20, marginBottom: 8 }}>Incoming requests</Text>
            {incoming.length === 0 ? (
              <Card><Text style={{ color: colors.muted }}>{online ? "No requests right now. Stay online." : "Go online to see requests."}</Text></Card>
            ) : (
              incoming.map((o) => (
                <Card key={o.id} style={{ marginBottom: 10 }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                    <Text style={{ color: colors.text, fontWeight: "700" }}>{o.serviceName}</Text>
                    <Pill label={o.distanceKm + " km"} />
                  </View>
                  <Text style={{ color: colors.muted, marginTop: 4 }}>{o.customerName} - {o.originAddress || "Nearby"}</Text>
                  <Text style={{ color: colors.text, marginTop: 4, fontWeight: "700" }}>~ {o.estimatedPrice} EGP - ETA {o.etaMinutes} min</Text>
                  <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
                    <Button title="Accept" style={{ flex: 1 }} onPress={() => accept(o.id, false)} />
                    <Button title="Decline" variant="outline" style={{ flex: 1 }} onPress={async () => { await api.patch("/orders/" + o.id + "/decline"); loadEmployee(); }} />
                  </View>
                </Card>
              ))
            )}
          </>
        ) : (
          <>
            <Card style={{ marginTop: 16, padding: 0, overflow: "hidden" }}>
              <View style={{ height: 170 }}>
                <MapView style={{ flex: 1 }} region={{ latitude: coords?.latitude ?? 30.0444, longitude: coords?.longitude ?? 31.2357, latitudeDelta: 0.03, longitudeDelta: 0.03 }}>
                  {coords ? <Marker coordinate={coords} title="You" pinColor={colors.glow2} /> : null}
                  {nearby.map((n) => (
                    <Marker key={n.id} coordinate={{ latitude: n.latitude, longitude: n.longitude }} title={n.firstName} description={n.employeeType} />
                  ))}
                </MapView>
              </View>
              <View style={{ padding: 12 }}>
                <Text style={{ color: colors.text, fontWeight: "700" }}>{nearby.length} providers near you</Text>
              </View>
            </Card>

            <Text style={{ color: colors.text, fontWeight: "800", fontSize: 18, marginTop: 20, marginBottom: 10 }}>What do you need?</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
              {ACTIONS.map((a) => {
                const isSos = a.key === "sos";
                return (
                  <TouchableOpacity
                    key={a.key}
                    onPress={() => (isSos ? triggerSos() : (a as any).category === "road_help" ? router.push("/road-help") : router.push({ pathname: "/(tabs)/order", params: { category: (a as any).category } }))}
                    style={{ width: "47%", backgroundColor: colors.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: isSos ? colors.danger : colors.border, alignItems: "center", gap: 8 }}
                  >
                    <View style={{ width: 48, height: 48, borderRadius: 999, backgroundColor: (isSos ? colors.danger : colors.glow1) + "33", alignItems: "center", justifyContent: "center" }}>
                      <Ionicons name={a.icon as any} size={24} color={isSos ? colors.danger : colors.glow2} />
                    </View>
                    <Text style={{ color: colors.text, fontWeight: "700" }}>{a.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={{ flexDirection: "row", gap: 12, marginTop: 16 }}>
              <Card style={{ flex: 1 }}>
                <Text style={{ color: colors.muted }}>Active orders</Text>
                <Text style={{ color: colors.text, fontSize: 24, fontWeight: "800" }}>{activeOrders.length}</Text>
              </Card>
              <Card style={{ flex: 1 }}>
                <Text style={{ color: colors.muted }}>Total orders</Text>
                <Text style={{ color: colors.text, fontSize: 24, fontWeight: "800" }}>{orders.length}</Text>
              </Card>
            </View>

            <Card style={{ marginTop: 16 }} onPress={() => router.push("/(tabs)/chat")}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Ionicons name="sparkles" size={22} color={colors.glow2} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: "700" }}>Ask the AI mechanic</Text>
                  <Text style={{ color: colors.muted }}>Describe your problem and get help instantly</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={colors.muted} />
              </View>
            </Card>

            {activeOrders.length > 0 ? (
              <>
                <Text style={{ color: colors.text, fontWeight: "800", fontSize: 18, marginTop: 20, marginBottom: 10 }}>Active</Text>
                {activeOrders.map((o) => (
                  <Card key={o.id} style={{ marginBottom: 10 }} onPress={() => router.push("/order/" + o.id)}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                      <Text style={{ color: colors.text, fontWeight: "700" }}>{o.serviceType?.nameEn}</Text>
                      <Pill label={o.orderStatus} />
                    </View>
                    <Text style={{ color: colors.muted, marginTop: 4 }}>{o.originAddress || "Tap to track"}</Text>
                  </Card>
                ))}
              </>
            ) : null}
          </>
        )}
      </ScrollView>

      {!isEmployee ? (
        <TouchableOpacity
          onPress={triggerSos}
          style={{ position: "absolute", right: 20, bottom: 24, backgroundColor: colors.danger, width: 64, height: 64, borderRadius: 999, alignItems: "center", justifyContent: "center", elevation: 6, shadowColor: "#000", shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } }}
        >
          <Text style={{ color: "#fff", fontWeight: "900", fontSize: 18 }}>SOS</Text>
        </TouchableOpacity>
      ) : null}
    </SafeAreaView>
  );
}