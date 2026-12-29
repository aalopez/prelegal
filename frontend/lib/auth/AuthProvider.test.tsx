import { act, render, renderHook, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "./AuthProvider";
import { mockAuthClient } from "./mockAuthClient";
import type { AuthClient } from "./types";

const wrapper = (client?: AuthClient) =>
  function Wrapper({ children }: { children: React.ReactNode }) {
    return <AuthProvider client={client}>{children}</AuthProvider>;
  };

describe("AuthProvider", () => {
  it("resolves to anonymous when there is no session", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.status).toBe("anonymous"));
    expect(result.current.user).toBeNull();
  });

  it("restores an existing session", async () => {
    await mockAuthClient.login("ann@acme.com", "x");
    const { result } = renderHook(() => useAuth(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.status).toBe("authenticated"));
    expect(result.current.user).toEqual({ email: "ann@acme.com" });
  });

  it("logs in and out", async () => {
    const { result } = renderHook(() => useAuth(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.status).toBe("anonymous"));
    await act(() => result.current.login("bob@globex.com", "pw"));
    expect(result.current).toMatchObject({ status: "authenticated", user: { email: "bob@globex.com" } });
    await act(() => result.current.logout());
    expect(result.current).toMatchObject({ status: "anonymous", user: null });
  });

  it("delegates to an injected client", async () => {
    const client: AuthClient = {
      getSession: vi.fn().mockResolvedValue({ email: "real@api.com" }),
      login: vi.fn(),
      logout: vi.fn().mockResolvedValue(undefined),
    };
    const { result } = renderHook(() => useAuth(), { wrapper: wrapper(client) });
    await waitFor(() => expect(result.current.user).toEqual({ email: "real@api.com" }));
    await act(() => result.current.logout());
    expect(client.logout).toHaveBeenCalled();
  });

  it("treats a failing session lookup as anonymous", async () => {
    const client = { ...mockAuthClient, getSession: vi.fn().mockRejectedValue(new Error("down")) };
    const { result } = renderHook(() => useAuth(), { wrapper: wrapper(client) });
    await waitFor(() => expect(result.current.status).toBe("anonymous"));
  });

  it("renders as loading on the server (prerender)", () => {
    function Status() {
      return <p>{useAuth().status}</p>;
    }
    expect(renderToString(<AuthProvider><Status /></AuthProvider>)).toContain("loading");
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
