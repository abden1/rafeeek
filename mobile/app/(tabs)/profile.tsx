import React, { useCallback, useState } from "react";
import { View, Text, ScrollView, TouchableOpacity } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Card, Pill, Button, TextField, Divider } from "../../src/components/ui";
import { useTheme } from "../../src/theme/ThemeContext";
import { useAuth } from "../../src/context/AuthContext";
import { api } from "../../src/api/client";

export default function Profile() {
  const { colors } = useTheme();
  const { user, isEmployee, refreshUser } = useAuth();
  const [orders, setOrders] = useState<any[]>([]);
  const [ledger, setLedger] = useState<any[]>([]);
  const [addingVehicle, setAddingVehicle] = useState(false);
  const [plate, setPlate] = useState("");
  const [make, setMake] = useState("");
  const [addingContact, setAddingContact] = useState(false);
  const [cName, setCName] = useState("");
  const [cPhone, setCPhone] = useState("");

  const load = useCallback(async () => {
    await refreshUser();
    try { setOrders(await api.get("/orders/mine")); } catch {}
    try { setLedger(await api.get("/points/ledger")); } catch {}
  }, [refreshUser]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const points = user?.pointsBalance?.currentBalance ?? 0;
  const progress = Math.min(100, (points/250)*100);
  const vehicles = (user as any)?.vehicles || [];
  const contacts = (user as any)?.emergencyContacts || [];

  const addVehicle = async () => {
    if (!plate) return;
    await api.post("/vehicles", { plateNumber: plate, make: make || undefined });
    setPlate(""); setMake(""); setAddingVehicle(false); load();
  };

  const addContact = async () => {
    if (!cName || !cPhone) return;
    await api.post("/emergency-contacts", { name: cName, phoneNumber: cPhone });
    setCName(""); setCPhone(""); setAddingContact(false); load();
  };

  const kycColor = user?.kycStatus === "approved" ? colors.glow2 : user?.kycStatus === "pending" ? "#E0A23F" : colors.danger;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }}>
        <View style={{ alignItems: "center", marginBottom: 16 }}>
          <View style={{ width: 88, height: 88, borderRadius: 999, backgroundColor: colors.glow1 + "44", alignItems: "center", justifyContent: "center" }}>
            <Ionicons name="person" size={44} color={colors.glow2} />
          </View>
          <Text style={{ color: colors.text, fontSize: 22, fontWeight: "800", marginTop: 12 }}>{user?.fullName}</Text>
          <Text style={{ color: colors.muted }}>@{user?.username}</Text>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
            <Pill label={user?.role || "customer"} />
            <Pill label={"KYC: " + (user?.kycStatus || "n/a")} color={kycColor} />
          </View>
        </View>

        <Card style={{ marginBottom: 16 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Ionicons name="mail" size={18} color={colors.muted} />
            <Text style={{ color: colors.text }}>{user?.email}</Text>
          </View>
          {(user as any)?.phoneNumber ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8 }}>
              <Ionicons name="call" size={18} color={colors.muted} />
              <Text style={{ color: colors.text }}>{(user as any).phoneNumber}</Text>
            </View>
          ) : null}
          {isEmployee ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8 }}>
              <Ionicons name="star" size={18} color={colors.glow2} />
              <Text style={{ color: colors.text }}>{Number((user as any)?.avgRating || 0).toFixed(1)} rating</Text>
            </View>
          ) : null}
        </Card>

        <Card style={{ marginBottom: 16 }} onPress={() => router.push("/rewards")}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ color: colors.text, fontWeight: "800", fontSize: 16 }}>{points} credits</Text>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <Text style={{ color: colors.glow2, fontWeight: "700" }}>Rewards Market</Text>
              <Ionicons name="chevron-forward" size={16} color={colors.glow2} />
            </View>
          </View>
          <View style={{ height: 10, backgroundColor: colors.cardAlt, borderRadius: 999, marginTop: 10, overflow: "hidden" }}>
            <View style={{ width: (progress + "%") as any, height: 10, backgroundColor: colors.glow2 }} />
          </View>
          <Text style={{ color: colors.muted, marginTop: 6, fontSize: 12 }}>Tap to spend your credits in the Rewards Market.</Text>
        </Card>

        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
          <Text style={{ color: colors.text, fontWeight: "800", fontSize: 18 }}>Vehicles</Text>
          <TouchableOpacity onPress={() => setAddingVehicle(!addingVehicle)}><Text style={{ color: colors.glow2, fontWeight: "700" }}>{addingVehicle ? "Close" : "Add"}</Text></TouchableOpacity>
        </View>
        {addingVehicle ? (
          <Card style={{ marginBottom: 10 }}>
            <TextField label="Plate number" value={plate} onChangeText={setPlate} placeholder="ABC 123" autoCapitalize="characters" />
            <TextField label="Make (optional)" value={make} onChangeText={setMake} placeholder="Toyota" />
            <Button title="Save vehicle" onPress={addVehicle} />
          </Card>
        ) : null}
        {vehicles.length === 0 && !addingVehicle ? <Text style={{ color: colors.muted, marginBottom: 12 }}>No vehicles added.</Text> : null}
        {vehicles.map((v: any) => (
          <Card key={v.id} style={{ marginBottom: 8 }}>
            <Text style={{ color: colors.text, fontWeight: "700" }}>{v.plateNumber}</Text>
            <Text style={{ color: colors.muted }}>{[v.make, v.model, v.color].filter(Boolean).join(" ") || "Vehicle"}</Text>
          </Card>
        ))}

        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 12, marginBottom: 8 }}>
          <Text style={{ color: colors.text, fontWeight: "800", fontSize: 18 }}>Emergency contacts</Text>
          <TouchableOpacity onPress={() => setAddingContact(!addingContact)}><Text style={{ color: colors.glow2, fontWeight: "700" }}>{addingContact ? "Close" : "Add"}</Text></TouchableOpacity>
        </View>
        {addingContact ? (
          <Card style={{ marginBottom: 10 }}>
            <TextField label="Name" value={cName} onChangeText={setCName} placeholder="Family member" autoCapitalize="words" />
            <TextField label="Phone" value={cPhone} onChangeText={setCPhone} placeholder="+2010..." keyboardType="phone-pad" />
            <Button title="Save contact" onPress={addContact} />
          </Card>
        ) : null}
        {contacts.map((c: any) => (
          <Card key={c.id} style={{ marginBottom: 8 }}>
            <Text style={{ color: colors.text, fontWeight: "700" }}>{c.name}</Text>
            <Text style={{ color: colors.muted }}>{c.phoneNumber}</Text>
          </Card>
        ))}

        <Text style={{ color: colors.text, fontWeight: "800", fontSize: 18, marginTop: 16, marginBottom: 8 }}>Recent orders</Text>
        {orders.length === 0 ? <Text style={{ color: colors.muted }}>No orders yet.</Text> : null}
        {orders.slice(0, 8).map((o) => (
          <Card key={o.id} style={{ marginBottom: 8 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
              <Text style={{ color: colors.text, fontWeight: "700" }}>{o.serviceType?.nameEn}</Text>
              <Pill label={o.orderStatus} />
            </View>
            <Text style={{ color: colors.muted, fontSize: 12, marginTop: 4 }}>{new Date(o.createdAt).toLocaleString()}</Text>
          </Card>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}