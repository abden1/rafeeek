import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { api, setOnUnauthorized } from "../api/client";
import { saveTokens, clearTokens, getAccessToken, getRefreshToken } from "../api/storage";
import { connectSocket, disconnectSocket } from "../lib/socket";
import { registerForPush } from "../lib/push";

export interface AuthUser {
  id: string;
  email: string;
  username: string;
  fullName: string;
  role: "customer" | "driver" | "mechanic" | "admin";
  kycStatus: string;
  accountStatus: string;
  plan: string;
  employeeType?: string | null;
  profilePhotoUrl?: string | null;
  pointsBalance?: { currentBalance: number; lifetimeEarned: number };
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  isEmployee: boolean;
  signIn: (identifier: string, password: string) => Promise<void>;
  signUp: (payload: any) => Promise<void>;
  oauthLogin: (provider: "google" | "apple", payload: any) => Promise<void>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({} as AuthContextValue);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  const startSocket = useCallback(async () => {
    const token = await getAccessToken();
    if (token) connectSocket(token);
  }, []);

  const registerPush = useCallback(async () => {
    const result = await registerForPush();
    if (result) {
      try {
        await api.post("/me/push-token", result);
      } catch {
        /* ignore push registration errors */
      }
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const profile = await api.get("/profile");
    setUser(profile);
  }, []);

  const bootstrap = useCallback(async () => {
    try {
      const token = await getAccessToken();
      if (!token) {
        setLoading(false);
        return;
      }
      const profile = await api.get("/profile");
      setUser(profile);
      await startSocket();
      registerPush();
    } catch {
      await clearTokens();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [startSocket, registerPush]);

  useEffect(() => {
    setOnUnauthorized(() => {
      setUser(null);
      disconnectSocket();
    });
    bootstrap();
  }, [bootstrap]);

  const finishAuth = async (res: any) => {
    await saveTokens(res.accessToken, res.refreshToken);
    await refreshUser();
    await startSocket();
    registerPush();
  };

  const signIn = async (identifier: string, password: string) => {
    const res = await api.post("/auth/login", { identifier, password }, false);
    await finishAuth(res);
  };

  const signUp = async (payload: any) => {
    const res = await api.post("/auth/signup", payload, false);
    await finishAuth(res);
  };

  const oauthLogin = async (provider: "google" | "apple", payload: any) => {
    const res = await api.post("/auth/oauth/" + provider, payload, false);
    await finishAuth(res);
  };

  const signOut = async () => {
    let refreshToken: string | null = null;
    try { refreshToken = await getRefreshToken(); } catch {}
    await clearTokens();
    disconnectSocket();
    setUser(null);
    if (refreshToken) {
      api.post("/auth/logout", { refreshToken }).catch(() => undefined);
    }
  };

  const isEmployee = user?.role === "driver" || user?.role === "mechanic";

  return (
    <AuthContext.Provider value={{ user, loading, isEmployee, signIn, signUp, oauthLogin, signOut, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);