import Constants from "expo-constants";
import { getAccessToken, getRefreshToken, saveTokens, clearTokens } from "./storage";

const API_URL: string = (Constants.expoConfig?.extra as any)?.apiUrl || "http://10.0.2.2:4000/api";

let onUnauthorized: (() => void) | null = null;
export function setOnUnauthorized(cb: () => void) {
  onUnauthorized = cb;
}

async function refreshTokens(): Promise<boolean> {
  const refreshToken = await getRefreshToken();
  if (!refreshToken) return false;
  try {
    const res = await fetch(API_URL + "/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    await saveTokens(data.accessToken, data.refreshToken);
    return true;
  } catch {
    return false;
  }
}

interface RequestOptions {
  method?: string;
  body?: any;
  auth?: boolean;
  retry?: boolean;
}

async function request<T = any>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, auth = true, retry = true } = opts;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (auth) {
    const token = await getAccessToken();
    if (token) headers["Authorization"] = "Bearer " + token;
  }

  let res: Response;
  try {
    res = await fetch(API_URL + path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Cannot reach the server. Please check your connection.");
  }

  if (res.status === 401 && auth && retry) {
    const refreshed = await refreshTokens();
    if (refreshed) return request<T>(path, { ...opts, retry: false });
    await clearTokens();
    if (onUnauthorized) onUnauthorized();
    throw new Error("Session expired");
  }

  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const message = data?.message || "Request failed";
    throw new Error(Array.isArray(message) ? message.join(", ") : message);
  }
  return data as T;
}

async function uploadForm<T = any>(path: string, form: FormData): Promise<T> {
  const token = await getAccessToken();
  const headers: Record<string, string> = {};
  if (token) headers["Authorization"] = "Bearer " + token;
  const res = await fetch(API_URL + path, { method: "POST", headers, body: form });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const message = data?.message || "Upload failed";
    throw new Error(Array.isArray(message) ? message.join(", ") : message);
  }
  return data as T;
}

export const api = {
  url: API_URL,
  get: <T = any>(path: string, auth = true) => request<T>(path, { method: "GET", auth }),
  post: <T = any>(path: string, body?: any, auth = true) => request<T>(path, { method: "POST", body, auth }),
  patch: <T = any>(path: string, body?: any, auth = true) => request<T>(path, { method: "PATCH", body, auth }),
  del: <T = any>(path: string, auth = true) => request<T>(path, { method: "DELETE", auth }),
  upload: uploadForm,
};