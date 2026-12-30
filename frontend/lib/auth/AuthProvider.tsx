"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { onUnauthorized } from "@/lib/api";
import { apiAuthClient } from "./apiAuthClient";
import type { AuthClient, Session } from "./types";

type AuthState =
  | { status: "loading"; user: null }
  | { status: "anonymous"; user: null }
  | { status: "authenticated"; user: Session };

type AuthContextValue = AuthState & {
  login(email: string, password: string): Promise<void>;
  signup(email: string, password: string): Promise<void>;
  logout(): Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

const fromSession = (user: Session | null): AuthState =>
  user ? { status: "authenticated", user } : { status: "anonymous", user: null };

export function AuthProvider({ client = apiAuthClient, children }: { client?: AuthClient; children: React.ReactNode }) {
  // Starts "loading" on the server/prerender and on first client render, so
  // hydration matches; the session is only read in an effect.
  const [state, setState] = useState<AuthState>({ status: "loading", user: null });

  useEffect(() => {
    let alive = true;
    client
      .getSession()
      .then((user) => alive && setState(fromSession(user)))
      .catch(() => alive && setState(fromSession(null)));
    // A session that expires (or a server restart) signs the user out; RequireAuth then redirects.
    const unsubscribe = onUnauthorized(() => alive && setState(fromSession(null)));
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [client]);

  const login = useCallback(
    async (email: string, password: string) => setState(fromSession(await client.login(email, password))),
    [client],
  );
  const signup = useCallback(
    async (email: string, password: string) => setState(fromSession(await client.signup(email, password))),
    [client],
  );
  const logout = useCallback(async () => {
    try {
      await client.logout();
    } catch (err) {
      // Signed out in this tab regardless; the server session stays until it expires.
      console.error("Sign-out request failed", err);
    }
    setState(fromSession(null));
  }, [client]);

  const value = useMemo(() => ({ ...state, login, signup, logout }), [state, login, signup, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
