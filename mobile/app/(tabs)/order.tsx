import React, { useEffect, useMemo, useState } from "react";
import { View, Text, ScrollView, TouchableOpacity, Alert } from "react-native";
import MapView, { Marker } from "../../src/components/Map";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Card, Button, TextField, Pill } from "../../src/components/ui";
import { useTheme } from "../../src/theme/ThemeContext";
import { useAuth } from "../../src/context/AuthContext";
import { api } from "../../src/api/client";
import { getCurrentLocation, describeCoords, watchLocation, Coords } from "../../src/lib/location";
import { haversineKm } from "../../src/lib/geo";

const TOW_TYPES = [
  { key: "tow", label: "Tow", hint: "Tow your vehicle to a destination you choose." },
  { key: "mechanic", label: "Mechanic", hint: "An on-site mechanic comes to repair your car." },
  { key: "tow_fix", label: "Tow & Fix", hint: "We tow your car to the nearest mechanic workshop." },
];

export default function OrderScreen() {
  const { colors } = useTheme();
  const { isEmployee } = useAuth();
  const params = useLocalSearchParams<{ service?: string }>();

  const [services, setServices] = useState<any[]>([]);
  const [selected, setSelected] = useState<string>(params.service && ["tow", "mechanic", "tow_fix"].includes(params.service) ? params.service : "tow");
  const [origin, setOrigin] = useState<Coords | null>(null);
  const [originAddress, setOriginAddress] = useState("");
  const [dest, setDest] = useState<Coords | null>(null);
  const [destAddress, setDestAddress] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [vehicleId, setVehicleId] = useState<string | undefined>();
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);

  const needsDestination = selected === "tow";
  const selectedHint = TOW_TYPES.find((t) => t.key === selected)?.hint;

  useEffect(() => {
    api.get("/services").then(setServices).catch(() => {});
    api.get("/vehicles").then(setVehicles).catch(() => {});
    (async () => {
      try {
        const c = await getCurrentLocation();
        setOrigin(c);
        setOriginAddress(await describeCoords(c));
      } catch {}
    })();
    let sub: { remove: () => void } | null = null;
    watchLocation((c) => setOrigin(c)).then((s) => { sub = s; });
    return () => { if (sub) sub.remove(); };
  }, []);

  useEffect(() => {
    if (query.trim().length < 3) {
      setResults([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const r = await api.get("/location/search?q=" + encodeURIComponent(query));
        setResults(r);
      } catch {}
    }, 400);
    return () => clearTimeout(t);
  }, [query]);

  const service = services.find((s) => s.key === selected);
  const distanceKm = useMemo(() => {
    if (needsDestination && origin && dest) return haversineKm(origin.latitude, origin.longitude, dest.latitude, dest.longitude);
    return 0;
  }, [origin, dest, needsDestination]);

  const estimate = service ? Math.round(Number(service.basePrice) + Number(service.pricePerKm)*distanceKm) : 0;
  const estimateHigh = Math.round(estimate*1.4);

  const confirm = async () => {
    if (!origin) return Alert.alert("Location needed", "We need your current location to send help.");
    if (needsDestination && !dest) return Alert.alert("Destination needed", "Please choose where to tow the vehicle.");
    setLoading(true);
    try {
      const res = await api.post("/orders", {
        serviceTypeKey: selected,
        originLatitude: origin.latitude,
        originLongitude: origin.longitude,
        originAddress,
        destLatitude: needsDestination ? dest?.latitude : undefined,
        destLongitude: needsDestination ? dest?.longitude : undefined,
        destAddress: needsDestination && dest ? destAddress : undefined,
        vehicleId,
        notes: notes || undefined,
      });
      router.push("/order/" + res.id);
    } catch (e: any) {
      Alert.alert("Could not create order", e.message);
    } finally {
      setLoading(false);
    }
  };

  if (isEmployee) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24 }}>
          <Ionicons name="briefcase" size={48} color={colors.glow2} />
          <Text style={{ color: colors.text, fontWeight: "800", fontSize: 18, marginTop: 12 }}>Provider mode</Text>
          <Text style={{ color: colors.muted, textAlign: "center", marginTop: 6 }}>Incoming requests appear on your Home screen when you are online.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Text style={{ color: colors.text, fontSize: 22, fontWeight: "800", marginBottom: 6 }}>Tow & Repair</Text>
        <Text style={{ color: colors.muted, marginBottom: 14 }}>Choose what you need, then confirm.</Text>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
          {TOW_TYPES.map((t) => (
            <TouchableOpacity
              key={t.key}
              onPress={() => { setSelected(t.key); setDest(null); setDestAddress(""); }}
              style={{ paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999, marginRight: 8, backgroundColor: selected === t.key ? colors.glow2 : colors.card, borderWidth: 1, borderColor: selected === t.key ? colors.glow2 : colors.border }}
            >
              <Text style={{ color: selected === t.key ? colors.onPrimary : colors.text, fontWeight: "700" }}>{t.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        {selectedHint ? <Text style={{ color: colors.muted, marginBottom: 14 }}>{selectedHint}</Text> : null}

        <Card style={{ padding: 0, overflow: "hidden", marginBottom: 16 }}>
          <View style={{ height: 180 }}>
            <MapView style={{ flex: 1 }} region={{ latitude: origin?.latitude ?? 30.0444, longitude: origin?.longitude ?? 31.2357, latitudeDelta: 0.05, longitudeDelta: 0.05 }}>
              {origin ? <Marker coordinate={origin} title="Pickup" pinColor={colors.glow2} /> : null}
              {dest ? <Marker coordinate={dest} title="Destination" pinColor={colors.danger} /> : null}
            </MapView>
          </View>
        </Card>

        <Text style={{ color: colors.text, fontWeight: "700", marginBottom: 6 }}>From</Text>
        <Card style={{ marginBottom: 14 }}>
          <Text style={{ color: colors.text }}>{originAddress || "Current location"}</Text>
        </Card>

        {needsDestination ? (
          <>
            <Text style={{ color: colors.text, fontWeight: "700", marginBottom: 6 }}>To</Text>
            <TextField value={query} onChangeText={setQuery} placeholder={destAddress || "Search destination"} />
            {results.map((r, i) => (
              <TouchableOpacity
                key={i}
                onPress={() => { setDest({ latitude: r.latitude, longitude: r.longitude }); setDestAddress(r.address || r.name); setQuery(""); setResults([]); }}
                style={{ paddingVertical: 10, borderBottomWidth: 1, borderColor: colors.border }}
              >
                <Text style={{ color: colors.text }}>{r.name}</Text>
                <Text style={{ color: colors.muted, fontSize: 12 }} numberOfLines={1}>{r.address}</Text>
              </TouchableOpacity>
            ))}
            {dest ? <Pill label={"Destination set: " + (destAddress || "selected")} /> : null}
          </>
        ) : selected === "tow_fix" ? (
          <Card style={{ marginBottom: 4 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Ionicons name="build" size={18} color={colors.glow2} />
              <Text style={{ color: colors.text, flex: 1 }}>We will tow you to the nearest available mechanic workshop.</Text>
            </View>
          </Card>
        ) : null}

        {vehicles.length > 0 ? (
          <>
            <Text style={{ color: colors.text, fontWeight: "700", marginTop: 14, marginBottom: 6 }}>Vehicle</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
              {vehicles.map((v) => (
                <TouchableOpacity key={v.id} onPress={() => setVehicleId(vehicleId === v.id ? undefined : v.id)} style={{ padding: 12, borderRadius: 12, marginRight: 8, backgroundColor: vehicleId === v.id ? colors.glow2 : colors.card, borderWidth: 1, borderColor: colors.border }}>
                  <Text style={{ color: vehicleId === v.id ? colors.onPrimary : colors.text, fontWeight: "600" }}>{v.plateNumber}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </>
        ) : null}

        <Text style={{ color: colors.text, fontWeight: "700", marginTop: 14, marginBottom: 6 }}>Notes (optional)</Text>
        <TextField value={notes} onChangeText={setNotes} placeholder="Describe the problem" multiline />

        <Card style={{ marginTop: 8, marginBottom: 16, backgroundColor: colors.cardAlt }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ color: colors.text, fontWeight: "700" }}>Estimated price</Text>
            <Text style={{ color: colors.glow2, fontWeight: "800", fontSize: 18 }}>{estimate} - {estimateHigh} EGP</Text>
          </View>
          {needsDestination && dest ? <Text style={{ color: colors.muted, marginTop: 4 }}>{distanceKm.toFixed(1)} km trip</Text> : null}
          {selected === "tow_fix" ? <Text style={{ color: colors.muted, marginTop: 4 }}>Final price depends on distance to the workshop.</Text> : null}
        </Card>

        <Button title="Confirm request" loading={loading} onPress={confirm} />
      </ScrollView>
    </SafeAreaView>
  );
}