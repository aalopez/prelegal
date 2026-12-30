import { afterEach, describe, expect, it, vi } from "vitest";
import { json, stubFetch } from "@/components/test-utils";
import { ApiError, GENERIC_ERROR, NETWORK_ERROR, apiFetch, onUnauthorized } from "./api";

afterEach(() => vi.unstubAllGlobals());

describe("apiFetch", () => {
  it("sends JSON and returns the parsed response", async () => {
    const fetchMock = stubFetch({ "POST /api/x": () => json(200, { ok: true }) });
    await expect(apiFetch("/api/x", { method: "POST", body: { a: 1 } })).resolves.toEqual({ ok: true });
    const init = fetchMock.mock.calls[0][1];
    expect(init?.headers).toEqual({ "Content-Type": "application/json" });
    expect(init?.body).toBe('{"a":1}');
  });

  it("sends no body or content type for GET, and returns undefined for 204", async () => {
    const fetchMock = stubFetch({ "GET /api/x": () => json(200, []), "DELETE /api/x": () => json(204) });
    await apiFetch("/api/x");
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ headers: undefined, body: undefined });
    await expect(apiFetch("/api/x", { method: "DELETE" })).resolves.toBeUndefined();
  });

  it("uses the server's message when it is a plain string, otherwise the fallback", async () => {
    stubFetch({
      "GET /a": () => json(409, { detail: "Taken." }),
      "GET /b": () => json(422, { detail: [{ msg: "bad" }] }),
      "GET /c": () => new Response("<html>", { status: 500 }),
    });
    await expect(apiFetch("/a")).rejects.toEqual(new ApiError("Taken.", 409));
    await expect(apiFetch("/b", { fallback: "Check the form." })).rejects.toThrow("Check the form.");
    await expect(apiFetch("/c")).rejects.toThrow(GENERIC_ERROR);
  });

  it("reports network failures with status 0", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const err = await apiFetch("/api/x").catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ message: NETWORK_ERROR, status: 0 });
  });

  it("tells listeners when a session is gone, except for the auth routes themselves", async () => {
    const listener = vi.fn();
    const unsubscribe = onUnauthorized(listener);
    stubFetch({ "GET /api/documents": () => json(401, { detail: "Please sign in to continue." }), "GET /api/auth/me": () => json(401) });
    await expect(apiFetch("/api/auth/me")).rejects.toThrow();
    expect(listener).not.toHaveBeenCalled();
    await expect(apiFetch("/api/documents")).rejects.toThrow("Please sign in to continue.");
    expect(listener).toHaveBeenCalledOnce();
    unsubscribe();
  });
});
