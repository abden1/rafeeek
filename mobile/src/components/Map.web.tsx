import React, { useEffect, useRef, useState } from "react";

const LEAFLET_JS = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
const LEAFLET_CSS = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";

let leafletPromise: Promise<any> | null = null;
function loadLeaflet(): Promise<any> {
  if (typeof window === "undefined") return Promise.resolve(null);
  const w = window as any;
  if (w.L) return Promise.resolve(w.L);
  if (leafletPromise) return leafletPromise;
  leafletPromise = new Promise((resolve) => {
    if (!document.getElementById("leaflet-css")) {
      const link = document.createElement("link");
      link.id = "leaflet-css";
      link.rel = "stylesheet";
      link.href = LEAFLET_CSS;
      document.head.appendChild(link);
    }
    const script = document.createElement("script");
    script.src = LEAFLET_JS;
    script.onload = () => resolve(w.L);
    script.onerror = () => resolve(null);
    document.body.appendChild(script);
  });
  return leafletPromise;
}

export function Marker(_props: any) {
  return null;
}

export default function MapView(props: any) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null);
  const layerRef = useRef<any>(null);
  const [ready, setReady] = useState(false);

  const region = props.region || props.initialRegion || { latitude: 30.0444, longitude: 31.2357, latitudeDelta: 0.05 };
  const lat = Number(region.latitude);
  const lng = Number(region.longitude);
  const delta = Number(region.latitudeDelta) || 0.05;
  const zoom = Math.max(3, Math.min(18, Math.round(Math.log2(360/delta))));

  const drawMarkers = (L: any) => {
    if (!layerRef.current) return;
    layerRef.current.clearLayers();
    React.Children.toArray(props.children).forEach((child: any) => {
      const coord = child && child.props && child.props.coordinate;
      if (coord && typeof coord.latitude === "number") {
        const color = (child.props && child.props.pinColor) || "#41B06E";
        const m = L.circleMarker([Number(coord.latitude), Number(coord.longitude)], {
          radius: 9,
          color: "#ffffff",
          weight: 2,
          fillColor: color,
          fillOpacity: 1,
        });
        if (child.props.title) m.bindTooltip(String(child.props.title));
        m.addTo(layerRef.current);
      }
    });
  };

  useEffect(() => {
    let cancelled = false;
    loadLeaflet().then((L) => {
      if (cancelled || !L || !containerRef.current) return;
      if (!mapRef.current) {
        mapRef.current = L.map(containerRef.current, { zoomControl: true, attributionControl: false }).setView([lat, lng], zoom);
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19 }).addTo(mapRef.current);
        layerRef.current = L.layerGroup().addTo(mapRef.current);
        setTimeout(() => mapRef.current && mapRef.current.invalidateSize(), 250);
      } else {
        mapRef.current.setView([lat, lng], zoom);
      }
      drawMarkers(L);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [lat, lng, zoom]);

  useEffect(() => {
    const L = (window as any).L;
    if (ready && L) drawMarkers(L);
  });

  return <div ref={containerRef} style={{ width: "100%", height: "100%", minHeight: 160 }} />;
}