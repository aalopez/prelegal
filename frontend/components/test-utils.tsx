import { render } from "@testing-library/react";
import { vi } from "vitest";
import { ToastProvider } from "@/components/ui/Toast";
import { ApiError } from "@/lib/api";
import { AuthProvider } from "@/lib/auth/AuthProvider";
import type { AuthClient, Session } from "@/lib/auth/types";

/**
 * Use with:
 *   vi.mock("next/navigation", async () => (await import("./test-utils")).navigation);
 */
export const router = { replace: vi.fn(), push: vi.fn() };
export const location = { pathname: "/", search: "" };
export const navigation = {
  useRouter: () => router,
  usePathname: () => location.pathname,
  useSearchParams: () => new URLSearchParams(location.search),
};

export function resetNavigation() {
  router.replace.mockReset();
  router.push.mockReset();
  location.pathname = "/";
  location.search = "";
}

/** An in-memory AuthClient: accounts live in a Map, the session in a variable. */
export function fakeAuthClient(session: Session | null = null) {
  let current = session;
  const accounts = new Map<string, string>();
  const client = {
    accounts,
    getSession: vi.fn(async () => current),
    login: vi.fn(async (email: string, password: string) => {
      if (accounts.get(email) !== password) throw new ApiError("Incorrect email or password.", 401);
      return (current = { email });
    }),
    signup: vi.fn(async (email: string, password: string) => {
      if (accounts.has(email)) throw new ApiError("An account with this email already exists. Sign in instead.", 409);
      accounts.set(email, password);
      return (current = { email });
    }),
    logout: vi.fn(async () => {
      current = null;
    }),
  } satisfies AuthClient & { accounts: Map<string, string> };
  return client;
}

/** Renders inside the app's providers, signed out unless an `auth` client says otherwise. */
export function renderWithProviders(ui: React.ReactElement, { auth = fakeAuthClient() }: { auth?: AuthClient } = {}) {
  return { auth, ...render(<AuthProvider client={auth}><ToastProvider>{ui}</ToastProvider></AuthProvider>) };
}

export const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

type Handler = (init: RequestInit) => Response | Promise<Response>;

/**
 * Stubs global fetch, routing by "METHOD path" (e.g. "POST /api/chat"). A list
 * of handlers is used in order, one per call. Unrouted calls fail the test.
 */
export function stubFetch(routes: Record<string, Handler | Handler[]>) {
  const queues = Object.fromEntries(Object.entries(routes).map(([k, v]) => [k, Array.isArray(v) ? [...v] : v]));
  const fetchMock = vi.fn(async (path: string, init: RequestInit = {}) => {
    const key = `${init.method ?? "GET"} ${path}`;
    const route = queues[key];
    const handler = Array.isArray(route) ? route.shift() : route;
    if (!handler) throw new Error(`unexpected fetch: ${key}`);
    return handler(init);
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

/** The parsed JSON body of the nth call to a stubbed fetch. */
export const bodyOf = (fetchMock: ReturnType<typeof stubFetch>, n = 0) => JSON.parse(String(fetchMock.mock.calls[n][1]?.body));
