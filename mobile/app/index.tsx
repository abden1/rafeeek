import React from "react";
import { View, Text, ActivityIndicator, Image } from "react-native";
import { Redirect } from "expo-router";
import { useAuth } from "../src/context/AuthContext";

export default function Index() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: "#141E46", alignItems: "center", justifyContent: "center" }}>
        <Image source={require("../assets/logo.png")} style={{ width: 130, height: 130, resizeMode: "contain" }} />
        <Text style={{ fontSize: 20, fontWeight: "700", color: "#FFF5E0", marginTop: 4 }}>Rafeek</Text>
        <ActivityIndicator color="#41B06E" style={{ marginTop: 24 }} />
      </View>
    );
  }

  if (!user) return <Redirect href="/(auth)/login" />;
  if (user.role === "admin") return <Redirect href="/admin/kyc" />;
  if (user.kycStatus === "not_submitted") return <Redirect href="/(onboarding)/kyc" />;
  return <Redirect href="/(tabs)/home" />;
}