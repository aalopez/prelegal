import { afterEach, describe, expect, it, vi } from "vitest";
import { bodyOf, json, stubFetch } from "@/components/test-utils";
import { apiAuthClient } from "./apiAuthClient";

afterEach(() => vi.unstubAllGlobals());

describe("apiAuthClient", () => {
  it("reads the session from /api/auth/me; 401 means signed out", async () => {
    stubFetch({ "GET /api/auth/me": [() => json(200, { email: "ann@acme.com" }), () => json(401, { detail: "Please sign in." })] });
    await expect(apiAuthClient.getSession()).resolves.toEqual({ email: "ann@acme.com" });
    await expect(apiAuthClient.getSession()).resolves.toBeNull();
  });

  it("treats other session lookup failures as errors", async () => {
    stubFetch({ "GET /api/auth/me": () => json(500) });
    await expect(apiAuthClient.getSession()).rejects.toThrow();
  });

  it("logs in and signs up with the credentials", async () => {
    const fetchMock = stubFetch({
      "POST /api/auth/login": () => json(200, { email: "ann@acme.com" }),
      "POST /api/auth/signup": () => json(201, { email: "bob@globex.com" }),
    });
    await expect(apiAuthClient.login("ann@acme.com", "pw")).resolves.toEqual({ email: "ann@acme.com" });
    expect(bodyOf(fetchMock, 0)).toEqual({ email: "ann@acme.com", password: "pw" });
    await expect(apiAuthClient.signup("bob@globex.com", "long enough")).resolves.toEqual({ email: "bob@globex.com" });
  });

  it("shows the server's message, or explains the rules for invalid sign-ups", async () => {
    stubFetch({
      "POST /api/auth/login": () => json(401, { detail: "Incorrect email or password." }),
      "POST /api/auth/signup": () => json(422, { detail: [{ msg: "too short" }] }),
    });
    await expect(apiAuthClient.login("a@b.co", "x")).rejects.toThrow("Incorrect email or password.");
    await expect(apiAuthClient.signup("a@b.co", "x")).rejects.toThrow(/at least 8 characters/);
  });

  it("logs out", async () => {
    const fetchMock = stubFetch({ "POST /api/auth/logout": () => json(204) });
    await expect(apiAuthClient.logout()).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
