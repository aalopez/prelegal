import { ApiError, apiFetch } from "@/lib/api";
import { MIN_PASSWORD_LENGTH, type AuthClient, type Session } from "./types";

/** Sessions are an HttpOnly cookie set by the backend; nothing is kept in the browser's storage. */
export const apiAuthClient: AuthClient = {
  async getSession() {
    try {
      return await apiFetch<Session>("/api/auth/me");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return null;
      throw err;
    }
  },
  login: (email, password) =>
    apiFetch<Session>("/api/auth/login", {
      method: "POST",
      body: { email, password },
      fallback: "Could not sign in. Check your email and password and try again.",
    }),
  signup: (email, password) =>
    apiFetch<Session>("/api/auth/signup", {
      method: "POST",
      body: { email, password },
      fallback: `Enter a valid email address and a password of at least ${MIN_PASSWORD_LENGTH} characters.`,
    }),
  logout: () => apiFetch<void>("/api/auth/logout", { method: "POST" }),
};
