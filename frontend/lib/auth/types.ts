// Keep in sync with MIN_PASSWORD in backend/app/api/auth.py.
export const MIN_PASSWORD_LENGTH = 8;

export interface Session {
  email: string;
}

/**
 * Boundary between the UI and whatever authenticates users: `apiAuthClient`
 * in the app, an in-memory fake in tests. Failures reject with an `ApiError`
 * whose message can be shown to the user.
 */
export interface AuthClient {
  /** The signed-in user, or null. */
  getSession(): Promise<Session | null>;
  login(email: string, password: string): Promise<Session>;
  /** Registers and signs in. */
  signup(email: string, password: string): Promise<Session>;
  logout(): Promise<void>;
}
