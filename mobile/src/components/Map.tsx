import React from "react";
import { View, Text } from "react-native";

let RNMaps: any = null;
try {
  RNMaps = require("react-native-maps");
} catch {
  RNMaps = null;
}

const RealMapView = RNMaps ? RNMaps.default : null;
export const Marker: any = RNMaps ? RNMaps.Marker : () => null;

function Fallback({ style }: any) {
  return (
    <View style={[{ alignItems: "center", justifyContent: "center", backgroundColor: "#dfe7ea" }, style]}>
      <Text style={{ color: "#445566", fontWeight: "700" }}>Map</Text>
      <Text style={{ color: "#8899aa", fontSize: 11, marginTop: 2 }}>Live map loads on your device</Text>
    </View>
  );
}

class MapBoundary extends React.Component<any, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {}
  render() {
    if (this.state.failed || !RealMapView) return <Fallback style={this.props.style} />;
    return <RealMapView {...this.props} />;
  }
}

export default function MapView(props: any) {
  return <MapBoundary {...props} />;
}