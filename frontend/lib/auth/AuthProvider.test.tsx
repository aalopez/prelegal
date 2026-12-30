import { act, render, renderHook, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeAuthClient, json, stubFetch } from "@/components/test-utils";
import { apiFetch } from "@/lib/api";
import { AuthProvider, useAuth } from "./AuthProvider";
import type { AuthClient } from "./types";

afterEach(() => vi.unstubAllGlobals());

const wrapper = (client: AuthClient) =>
  function Wrapper({ children }: { children: React.ReactNode }) {
    return <AuthProvider client={client}>{children}</AuthProvider>;
  };

describe("AuthProvider", () => {
  it("resolves to anonymous when there is no session", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper: wrapper(fakeAuthClient()) });
    await waitFor(() => expect(result.current.status).toBe("anonymous"));
    expect(result.current.user).toBeNull();
  });

  it("restores an existing session", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper: wrapper(fakeAuthClient({ email: "ann@acme.com" })) });
    await waitFor(() => expect(result.current.status).toBe("authenticated"));
    expect(result.current.user).toEqual({ email: "ann@acme.com" });
  });

  it("signs up, logs out and logs back in", async () => {
    const client = fakeAuthClient();
    const { result } = renderHook(() => useAuth(), { wrapper: wrapper(client) });
    await waitFor(() => expect(result.current.status).toBe("anonymous"));
    await act(() => result.current.signup("bob@globex.com", "password1"));
    expect(result.current).toMatchObject({ status: "authenticated", user: { email: "bob@globex.com" } });
    await act(() => result.current.logout());
    expect(result.current).toMatchObject({ status: "anonymous", user: null });
    await act(() => result.current.login("bob@globex.com", "password1"));
    expect(result.current.status).toBe("authenticated");
  });

  it("stays signed out when login fails, and passes the error on", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper: wrapper(fakeAuthClient()) });
    await waitFor(() => expect(result.current.status).toBe("anonymous"));
    await expect(act(() => result.current.login("nobody@x.com", "pw"))).rejects.toThrow("Incorrect email or password.");
    expect(result.current.status).toBe("anonymous");
  });

  it("signs out locally even if the server cannot be reached", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const client = { ...fakeAuthClient({ email: "ann@acme.com" }), logout: vi.fn().mockRejectedValue(new Error("down")) };
    const { result } = renderHook(() => useAuth(), { wrapper: wrapper(client) });
    await waitFor(() => expect(result.current.status).toBe("authenticated"));
    await act(() => result.current.logout());
    expect(result.current.status).toBe("anonymous");
  });

  it("signs out when an API call finds the session gone", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper: wrapper(fakeAuthClient({ email: "ann@acme.com" })) });
    await waitFor(() => expect(result.current.status).toBe("authenticated"));
    stubFetch({ "GET /api/documents": () => json(401, { detail: "Please sign in to continue." }) });
    await act(() => apiFetch("/api/documents").catch(() => {}));
    expect(result.current.status).toBe("anonymous");
  });

  it("treats a failing session lookup as anonymous", async () => {
    const client = { ...fakeAuthClient(), getSession: vi.fn().mockRejectedValue(new Error("down")) };
    const { result } = renderHook(() => useAuth(), { wrapper: wrapper(client) });
    await waitFor(() => expect(result.current.status).toBe("anonymous"));
  });

  it("renders as loading on the server (prerender)", () => {
    function Status() {
      return <p>{useAuth().status}</p>;
    }
    expect(renderToString(<AuthProvider client={fakeAuthClient()}><Status /></AuthProvider>)).toContain("loading");
  });

  it("throws when used outside the provider", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    function Orphan() {
      useAuth();
      return null;
    }
    expect(() => render(<Orphan />)).toThrow(/AuthProvider/);
  });
});
