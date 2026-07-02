export const palette = {
  light: {
    bg: "#FFF5E0",
    glow1: "#8DECB4",
    glow2: "#41B06E",
    text: "#141E46",
    card: "#FFFFFF",
    cardAlt: "#FBF3DD",
    muted: "#6B7280",
    border: "#EAE2CC",
    danger: "#E04F5F",
    onPrimary: "#FFFFFF",
  },
  dark: {
    bg: "#141E46",
    glow1: "#41B06E",
    glow2: "#8DECB4",
    text: "#FFF5E0",
    card: "#1E2A5A",
    cardAlt: "#243370",
    muted: "#9AA4C0",
    border: "#2A3A6E",
    danger: "#FF6B7A",
    onPrimary: "#0B1230",
  },
};

export type ThemeColors = typeof palette.light;
export type ThemeName = "light" | "dark";