import type { AuthClient, Session } from "./types";

export const SESSION_KEY = "prelegal.session";

/**
 * Mock auth: any credentials are accepted and the "session" lives in
 * localStorage. This is UX only and provides no security.
 */
export const mockAuthClient: AuthClient = {
  async getSession() {
    try {
      const s = JSON.parse(localStorage.getItem(SESSION_KEY) ?? "null");
      return typeof s?.email === "string" && s.email ? { email: s.email } : null;
    } catch {
      return null;
    }
  },
  async login(email) {
    const session: Session = { email: email.trim() };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  },
  async logout() {
    localStorage.removeItem(SESSION_KEY);
  },
};
