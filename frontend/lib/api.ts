/** JSON calls to the FastAPI backend (same origin as the static export, so the session cookie is sent). */

/** Error with a message that is safe to show to the user. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export const NETWORK_ERROR = "Could not reach the server. Check your connection and try again.";
export const GENERIC_ERROR = "Something went wrong. Please try again.";

/** The message to show for a failed call: the ApiError's own, or `fallback` for anything unexpected. */
export function errorMessage(err: unknown, fallback = GENERIC_ERROR): string {
  if (err instanceof ApiError) return err.message;
  console.error(err);
  return fallback;
}

// Told when a call outside /api/auth/ finds the session gone (the AuthProvider signs the user out).
const unauthorizedListeners = new Set<() => void>();

export function onUnauthorized(listener: () => void): () => void {
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
}

export interface ApiOptions {
  method?: "GET" | "POST" | "DELETE";
  body?: unknown;
  /** Shown when the server gives no user-facing message (validation errors, HTML error pages). */
  fallback?: string;
}

export async function apiFetch<T>(path: string, { method = "GET", body, fallback = GENERIC_ERROR }: ApiOptions = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(NETWORK_ERROR, 0);
  }
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith("/api/auth/")) unauthorizedListeners.forEach((l) => l());
    const detail = await res.json().then((b) => b?.detail, () => undefined);
    // FastAPI validation errors carry a list in `detail`; only plain strings are user-facing.
    throw new ApiError(typeof detail === "string" ? detail : fallback, res.status);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}
