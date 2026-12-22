"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { setAuthToken } from "../api/budgetApi";
import axios from "axios";

type User = { email: string; name?: string; role?: string } | null;

type AuthContextValue = {
  user: User;
  token: string | null;
  loginWithIdToken: (idToken: string, scope?: string) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User>(null);
  const [token, setToken] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<string | null>(null);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    // hydrate from localStorage
    const saved = localStorage.getItem("wb:auth");
    if (saved) {
      try {
        const obj = JSON.parse(saved);
        if (obj?.token) {
          setToken(obj.token);
          setAuthToken(obj.token);
        }
        if (typeof obj?.refreshToken === "string") setRefreshToken(obj.refreshToken);
        if (obj?.user) setUser(obj.user);
      } catch (err) {
        // ignore
      }
    }
    setInitialized(true);
  }, []);

  useEffect(() => {
    if (!initialized) return;
    if (token) {
      setAuthToken(token);
      localStorage.setItem("wb:auth", JSON.stringify({ token, refreshToken, user }));
    } else {
      setAuthToken(null);
      localStorage.removeItem("wb:auth");
    }
  }, [initialized, token, refreshToken, user]);

  useEffect(() => {
    const onExpired = () => {
      setToken(null);
      setRefreshToken(null);
      setUser(null);
    };
    const onUpdated = (event: Event) => {
      const session = (event as CustomEvent<{ token?: string; refreshToken?: string; user?: User }>).detail;
      if (session?.token) setToken(session.token);
      if (session?.refreshToken) setRefreshToken(session.refreshToken);
      if (session?.user) setUser(session.user);
    };
    window.addEventListener("wb:auth-expired", onExpired);
    window.addEventListener("wb:auth-updated", onUpdated);
    return () => {
      window.removeEventListener("wb:auth-expired", onExpired);
      window.removeEventListener("wb:auth-updated", onUpdated);
    };
  }, []);

  const loginWithIdToken = async (idToken: string, scope = "budget") => {
    // send to backend to exchange for app JWT
    const resp = await axios.post(
      `${process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:9000"}/auth/google`,
      { idToken, scope },
    );
    const data = resp.data;
    const appToken = data.token;
    setToken(appToken);
    setRefreshToken(data.refreshToken ?? null);
    // set backend API auth header immediately to avoid race
    setAuthToken(appToken);
    setUser(data.user);

    // If there was a pending share token, accept it
  };

  const logout = () => {
    const savedRefreshToken = refreshToken;
    const apiBase = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:9000/api").replace(/\/+$/, "").replace(/\/api$/, "");
    if (savedRefreshToken) {
      void axios.post(`${apiBase}/api/auth/logout`, { refreshToken: savedRefreshToken }).catch(() => {});
    }
    setToken(null);
    setRefreshToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, loginWithIdToken, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
