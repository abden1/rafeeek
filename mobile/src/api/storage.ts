import { Platform } from "react-native";
import { setItemAsync, getItemAsync, deleteItemAsync } from "expo-secure-store";

const ACCESS = "rafeek_access";
const REFRESH = "rafeek_refresh";
const isWeb = Platform.OS === "web";

async function setItem(key: string, value: string) {
  if (isWeb) {
    window.localStorage.setItem(key, value);
    return;
  }
  await setItemAsync(key, value);
}

async function getItem(key: string): Promise<string | null> {
  if (isWeb) return window.localStorage.getItem(key);
  return getItemAsync(key);
}

async function removeItem(key: string) {
  if (isWeb) {
    window.localStorage.removeItem(key);
    return;
  }
  await deleteItemAsync(key);
}

export async function saveTokens(accessToken: string, refreshToken: string) {
  await setItem(ACCESS, accessToken);
  await setItem(REFRESH, refreshToken);
}

export async function getAccessToken() {
  return getItem(ACCESS);
}

export async function getRefreshToken() {
  return getItem(REFRESH);
}

export async function clearTokens() {
  await removeItem(ACCESS);
  await removeItem(REFRESH);
}