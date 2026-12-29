export interface Session {
  email: string;
}

/**
 * Boundary between the UI and whatever authenticates users. The V1 foundation
 * ships a mock; real sign-up/sign-in will provide an implementation backed by
 * the FastAPI /api routes without changing any component.
 */
export interface AuthClient {
  getSession(): Promise<Session | null>;
  login(email: string, password: string): Promise<Session>;
  logout(): Promise<void>;
}
