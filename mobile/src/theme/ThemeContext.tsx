import React, { createContext, useContext, useEffect, useState } from "react";
import { useColorScheme, Platform } from "react-native";
import { getItemAsync, setItemAsync } from "expo-secure-store";
import { palette, ThemeColors, ThemeName } from "./colors";

type Mode = "light" | "dark" | "system";

interface ThemeContextValue {
  colors: ThemeColors;
  name: ThemeName;
  mode: Mode;
  setMode: (m: Mode) => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  colors: palette.light,
  name: "light",
  mode: "system",
  setMode: () => undefined,
});

async function loadMode(): Promise<string | null> {
  if (Platform.OS === "web") {
    try {
      return window.localStorage.getItem("themeMode");
    } catch {
      return null;
    }
  }
  return getItemAsync("themeMode");
}

async function persistMode(m: string) {
  if (Platform.OS === "web") {
    try {
      window.localStorage.setItem("themeMode", m);
    } catch {
      /* ignore */
    }
    return;
  }
  await setItemAsync("themeMode", m);
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<Mode>("system");

  useEffect(() => {
    loadMode().then((v) => {
      if (v === "light" || v === "dark" || v === "system") setModeState(v);
    });
  }, []);

  const setMode = (m: Mode) => {
    setModeState(m);
    persistMode(m);
  };

  const name: ThemeName = mode === "system" ? (system === "dark" ? "dark" : "light") : mode;
  const colors = palette[name];

  return <ThemeContext.Provider value={{ colors, name, mode, setMode }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);