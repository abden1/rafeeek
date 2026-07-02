import React, { useEffect, useRef, useState } from "react";
import { View, Text, ScrollView, TouchableOpacity, Alert, Linking } from "react-native";
import MapView, { Marker } from "../../src/components/Map";
import { useLocalSearchParams, router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Card, Pill, Button } from "../../src/components/ui";
import { useTheme } from "../../src/theme/ThemeContext";
import { useAuth } from "../../src/context/AuthContext";
import { api } from "../../src/api/client";
import { getSocket } from "../../src/lib/socket";
import { getCurrentLocation } from "../../src/lib/location";

const EMP_NEXT: Record<string, { status: string; label: string } | undefined> = {
  accepted: { status: "en_route", label: "Start driving" },
  en_route: { status: "arrived", label: "I have arrived" },
  arrived: { status: "in_progress", label: "Start service" },
  in_progress: { status: "completed", label: "Complete service" },
};

export default function OrderTracking() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [order, setOrder] = useState<any>(null);
  const [empLoc, setEmpLoc] = useState<{ latitude: number; longitude: number } | null>(null);
  const [eta, setEta] = useState<number | null>(null);
  const [fallback, setFallback] = useState(false);
  const [rated, setRated] = useState(false);

  const isSos = order?.priority === "sos";
  const isCustomer = order && user?.id === order.customerId;
  const isAssignedEmployee = order && user?.id === order.employeeId;
  const active = order && !["completed", "cancelled", "expired"].includes(order.orderStatus);

  const load = async () => {
    try {
      const o = await api.get("/orders/" + id);
      setOrder(o);
      if (o.employee?.lastLat) setEmpLoc({ latitude: Number(o.employee.lastLat), longitude: Number(o.employee.lastLng) });
    } catch (e: any) {
      Alert.alert("Error", e.message);
    }
  };

  useEffect(() => {
    load();
    const socket = getSocket();
    if (socket && id) {
      socket.emit("order:subscribe", { orderId: id });
      socket.on("order:accepted", (d: any) => { setEta(d.etaMinutes); load(); });
      socket.on("sos:accepted", (d: any) => { setEta(d.etaMinutes); load(); });
      socket.on("order:status", () => load());
      socket.on("sos:resolved", () => load());
      socket.on("sos:expanding", () => load());
      socket.on("sos:fallback", () => setFallback(true));
      socket.on("employee:location", (d: any) => setEmpLoc({ latitude: d.latitude, longitude: d.longitude }));
      return () => {
        socket.emit("order:unsubscribe", { orderId: id });
        socket.off("order:accepted");
        socket.off("sos:accepted");
        socket.off("order:status");
        socket.off("sos:resolved");
        socket.off("sos:expanding");
        socket.off("sos:fallback");
        socket.off("employee:location");
      };
    }
  }, [id]);

  useEffect(() => {
    if (isAssignedEmployee && active) {
      const socket = getSocket();
      const iv = setInterval(async () => {
        try {
          const c = await getCurrentLocation();
          socket?.emit("location:update", { latitude: c.latitude, longitude: c.longitude, orderId: id });
          setEmpLoc(c);
        } catch {}
      }, 8000);
      return () => clearInterval(iv);
    }
  }, [isAssignedEmployee, active, id]);

  const updateStatus = async (status: string) => {
    try {
      await api.patch("/orders/" + id + "/status", { status });
      load();
    } catch (e: any) {
      Alert.alert("Error", e.message);
    }
  };

  const cancel = () => {
    Alert.alert("Cancel order?", "Are you sure?", [
      { text: "No", style: "cancel" },
      { text: "Yes, cancel", style: "destructive", onPress: async () => { await api.patch("/orders/" + id + "/cancel", { reason: "Cancelled by user" }); load(); } },
    ]);
  };

  const rate = async (value: number) => {
    try { await api.post("/orders/" + id + "/rate", { rating: value }); setRated(true); } catch (e: any) { Alert.alert("Error", e.message); }
  };

  if (!order) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ color: colors.muted }}>Loading order...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const origin = { latitude: Number(order.originLatitude), longitude: Number(order.originLongitude) };
  const dest = order.destLatitude ? { latitude: Number(order.destLatitude), longitude: Number(order.destLongitude) } : null;
  const next = isAssignedEmployee ? EMP_NEXT[order.orderStatus] : undefined;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <View style={{ flexDirection: "row", alignItems: "center", padding: 16, gap: 12 }}>
        <TouchableOpacity onPress={() => router.back()}><Ionicons name="chevron-back" size={26} color={colors.text} /></TouchableOpacity>
        <Text style={{ color: colors.text, fontWeight: "800", fontSize: 18 }}>{isSos ? "SOS Emergency" : order.serviceType?.nameEn}</Text>
        {isSos ? <Pill label="SOS" color={colors.danger} /> : null}
      </View>

      <View style={{ height: 280 }}>
        <MapView style={{ flex: 1 }} region={{ ...origin, latitudeDelta: 0.03, longitudeDelta: 0.03 }}>
          <Marker coordinate={origin} title="Pickup" pinColor={colors.glow2} />
          {dest ? <Marker coordinate={dest} title="Destination" pinColor={colors.danger} /> : null}
          {empLoc ? <Marker coordinate={empLoc} title="Provider"><Ionicons name="car" size={28} color={isSos ? colors.danger : colors.glow2} /></Marker> : null}
        </MapView>
      </View>

      <ScrollView contentContainerStyle={{ padding: 20 }}>
        {fallback ? (
          <Card style={{ marginBottom: 16, borderColor: colors.danger }}>
            <Text style={{ color: colors.danger, fontWeight: "800", fontSize: 16 }}>No providers available</Text>
            <Text style={{ color: colors.text, marginTop: 6 }}>Please call emergency services immediately.</Text>
            <Button title="Call 123" variant="danger" style={{ marginTop: 10 }} onPress={() => Linking.openURL("tel:123")} />
          </Card>
        ) : null}

        <Card style={{ marginBottom: 16 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ color: colors.text, fontWeight: "800", fontSize: 16, textTransform: "capitalize" }}>{order.orderStatus.replace("_", " ")}</Text>
            {eta ? <Pill label={"ETA " + eta + " min"} /> : null}
          </View>
          {order.employee ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12 }}>
              <View style={{ width: 44, height: 44, borderRadius: 999, backgroundColor: colors.glow1 + "44", alignItems: "center", justifyContent: "center" }}>
                <Ionicons name="person" size={22} color={colors.glow2} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: "700" }}>{order.employee.fullName?.split(" ")[0]}</Text>
                <Text style={{ color: colors.muted }}>{Number(order.employee.avgRating || 0).toFixed(1)} star rating</Text>
              </View>
            </View>
          ) : (
            <Text style={{ color: colors.muted, marginTop: 8 }}>{active ? "Finding the nearest provider..." : ""}</Text>
          )}
        </Card>

        {order.estimatedPrice ? (
          <Card style={{ marginBottom: 16 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={{ color: colors.muted }}>{order.finalPrice ? "Final price" : "Estimated price"}</Text>
              <Text style={{ color: colors.text, fontWeight: "800" }}>{Number(order.finalPrice || order.estimatedPrice)} EGP</Text>
            </View>
          </Card>
        ) : null}

        {isSos && isAssignedEmployee ? (
          <Button title="Call ambulance and mark called" variant="danger" style={{ marginBottom: 10 }} onPress={async () => { Linking.openURL("tel:123"); await api.patch("/sos/" + id + "/ambulance-called"); load(); }} />
        ) : null}

        {next ? <Button title={next.label} style={{ marginBottom: 10 }} onPress={() => updateStatus(next.status)} /> : null}

        {isCustomer && active ? <Button title="Cancel order" variant="outline" style={{ marginBottom: 10 }} onPress={cancel} /> : null}

        {isCustomer && order.orderStatus === "completed" && !rated ? (
          <Card>
            <Text style={{ color: colors.text, fontWeight: "700", marginBottom: 10 }}>Rate your provider</Text>
            <View style={{ flexDirection: "row", gap: 10, justifyContent: "center" }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <TouchableOpacity key={n} onPress={() => rate(n)}>
                  <Ionicons name="star" size={32} color={colors.glow2} />
                </TouchableOpacity>
              ))}
            </View>
          </Card>
        ) : null}
        {rated ? <Text style={{ color: colors.glow2, textAlign: "center", marginTop: 10 }}>Thanks for your feedback!</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
}