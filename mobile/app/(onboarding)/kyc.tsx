import React, { useState } from "react";
import { View, Text, TouchableOpacity, Image, Platform } from "react-native";
import { router } from "expo-router";
import { launchCameraAsync, requestCameraPermissionsAsync } from "expo-image-picker";
import { getDocumentAsync } from "expo-document-picker";
import { Ionicons } from "@expo/vector-icons";
import { Screen, Heading, SubText, Button, Card } from "../../src/components/ui";
import { useTheme } from "../../src/theme/ThemeContext";
import { useAuth } from "../../src/context/AuthContext";
import { api } from "../../src/api/client";
import { confirmAction, notify } from "../../src/lib/dialog";

const CUSTOMER_DOCS = [
  { key: "car_license_front", label: "Car License (Front)" },
  { key: "car_license_back", label: "Car License (Back)" },
  { key: "profile_photo", label: "Profile Photo" },
];

const EMPLOYEE_DOCS = [
  { key: "national_id_front", label: "National ID (Front)" },
  { key: "national_id_back", label: "National ID (Back)" },
  { key: "employee_photo", label: "Your Photo" },
  { key: "criminal_record", label: "Criminal Record Certificate" },
  { key: "driver_license", label: "Driver License" },
  { key: "vehicle_registration", label: "Vehicle Registration" },
];

interface PickedFile { uri: string; name: string; type: string; file?: any }

export default function Kyc() {
  const { colors } = useTheme();
  const { user, refreshUser } = useAuth();
  const isEmployee = user?.role === "driver" || user?.role === "mechanic";
  const docs = isEmployee ? EMPLOYEE_DOCS : CUSTOMER_DOCS;
  const [files, setFiles] = useState<Record<string, PickedFile>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const pickFromDevice = async (key: string) => {
    const res = await getDocumentAsync({ type: ["image/*", "application/pdf"], copyToCacheDirectory: true, multiple: false });
    if (!res.canceled && res.assets && res.assets[0]) {
      const a: any = res.assets[0];
      setFiles((prev) => ({ ...prev, [key]: { uri: a.uri, name: a.name || key, type: a.mimeType || "application/octet-stream", file: a.file } }));
    }
  };

  const pickFromCamera = async (key: string) => {
    const perm = await requestCameraPermissionsAsync();
    if (!perm.granted) return notify("Permission needed", "Camera permission is required.");
    const res = await launchCameraAsync({ quality: 0.6 });
    if (!res.canceled && res.assets && res.assets[0]) {
      const a = res.assets[0];
      setFiles((prev) => ({ ...prev, [key]: { uri: a.uri, name: a.fileName || key + ".jpg", type: a.mimeType || "image/jpeg" } }));
    }
  };

  const choose = (key: string) => {
    if (Platform.OS === "web") {
      pickFromDevice(key);
      return;
    }
    confirmAction("Upload document", "Pick a file from your device, or use the camera.", () => pickFromCamera(key), "Use Camera");
    pickFromDevice(key);
  };

  const submit = async () => {
    const missing = docs.filter((d) => !files[d.key]);
    if (missing.length > 0) {
      setError("Please upload: " + missing.map((m) => m.label).join(", "));
      return;
    }
    setLoading(true);
    setError("");
    try {
      const form = new FormData();
      form.append("userType", isEmployee ? "employee" : "customer");
      if (isEmployee) form.append("employeeType", user?.role === "mechanic" ? "mechanic" : "driver");
      for (const d of docs) {
        const f = files[d.key];
        if (Platform.OS === "web") {
          let blob = f.file;
          if (!blob) {
            const resp = await fetch(f.uri);
            blob = await resp.blob();
          }
          form.append(d.key, blob, f.name);
        } else {
          form.append(d.key, { uri: f.uri, name: f.name, type: f.type } as any);
        }
      }
      await api.upload("/kyc/submit", form);
      await refreshUser();
      notify("Submitted", "Your documents are under review. You can continue using the app.");
      router.replace("/(onboarding)/location");
    } catch (e: any) {
      setError(e.message || "Upload failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen scroll>
      <Heading style={{ marginTop: 8 }}>Identity verification</Heading>
      <SubText style={{ marginTop: 6, marginBottom: 16 }}>
        {isEmployee ? "As an employee, upload the documents below for verification." : "Upload your documents to verify your account."}
      </SubText>

      {docs.map((d) => {
        const f = files[d.key];
        const isImage = f && (f.type || "").startsWith("image");
        return (
          <Card key={d.key} style={{ marginBottom: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1 }}>
                {f && isImage ? (
                  <Image source={{ uri: f.uri }} style={{ width: 48, height: 48, borderRadius: 8 }} />
                ) : (
                  <View style={{ width: 48, height: 48, borderRadius: 8, backgroundColor: colors.cardAlt, alignItems: "center", justifyContent: "center" }}>
                    <Ionicons name={f ? "document-text" : "cloud-upload-outline"} size={22} color={f ? colors.glow2 : colors.muted} />
                  </View>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: "600" }}>{d.label}</Text>
                  {f ? <Text style={{ color: colors.muted, fontSize: 12 }} numberOfLines={1}>{f.name}</Text> : null}
                </View>
              </View>
              <TouchableOpacity onPress={() => choose(d.key)}>
                <Text style={{ color: colors.glow2, fontWeight: "700" }}>{f ? "Change" : "Upload"}</Text>
              </TouchableOpacity>
            </View>
          </Card>
        );
      })}

      {error ? <Text style={{ color: colors.danger, marginVertical: 10 }}>{error}</Text> : null}
      <Button title="Submit for review" onPress={submit} loading={loading} style={{ marginTop: 8 }} />
      <Button title="Skip for now" variant="ghost" style={{ marginTop: 10 }} onPress={() => router.replace("/(onboarding)/location")} />
    </Screen>
  );
}