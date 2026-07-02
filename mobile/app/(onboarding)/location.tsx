import React, { useEffect, useState } from "react";
import { View, Text, ActivityIndicator } from "react-native";
import MapView, { Marker } from "../../src/components/Map";
import { router } from "expo-router";
import { Screen, Heading, SubText, Button } from "../../src/components/ui";
import { useTheme } from "../../src/theme/ThemeContext";
import { getCurrentLocation, describeCoords, Coords } from "../../src/lib/location";
import { api } from "../../src/api/client";

export default function LocationScreen() {
  const { colors } = useTheme();
  const [coords, setCoords] = useState<Coords | null>(null);
  const [address, setAddress] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const detect = async () => {
    setLoading(true);
    setError("");
    try {
      const c = await getCurrentLocation();
      setCoords(c);
      const addr = await describeCoords(c);
      setAddress(addr);
      await api.post("/location/update", { latitude: c.latitude, longitude: c.longitude });
    } catch (e: any) {
      setError(e.message || "Could not get your location");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    detect();
  }, []);

  return (
    <Screen padded={false}>
      <View style={{ flex: 1 }}>
        <MapView
          style={{ flex: 1 }}
          region={{ latitude: coords?.latitude ?? 30.0444, longitude: coords?.longitude ?? 31.2357, latitudeDelta: coords ? 0.01 : 0.08, longitudeDelta: coords ? 0.01 : 0.08 }}
        >
          {coords ? <Marker coordinate={coords} title="You are here" /> : null}
        </MapView>
      </View>

      <View style={{ padding: 20, backgroundColor: colors.bg }}>
        <Heading style={{ fontSize: 20 }}>Confirm your location</Heading>
        <SubText style={{ marginTop: 6 }}>{address || "We use your location to send help to the right place."}</SubText>
        {error ? <Text style={{ color: colors.danger, marginTop: 8 }}>{error}</Text> : null}
        <Button title={coords ? "Confirm and continue" : "Enable location"} loading={loading} onPress={coords ? () => router.replace("/(tabs)/home") : detect} style={{ marginTop: 14 }} />
      </View>
    </Screen>
  );
}