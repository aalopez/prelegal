import { describe, expect, it } from "vitest";
import { mockAuthClient, SESSION_KEY } from "./mockAuthClient";

describe("mockAuthClient", () => {
  it("has no session by default", async () => {
    expect(await mockAuthClient.getSession()).toBeNull();
  });

  it("accepts any credentials and persists the session", async () => {
    expect(await mockAuthClient.login("  ann@acme.com ", "whatever")).toEqual({ email: "ann@acme.com" });
    expect(await mockAuthClient.getSession()).toEqual({ email: "ann@acme.com" });
  });

  it("clears the session on logout", async () => {
    await mockAuthClient.login("ann@acme.com", "x");
    await mockAuthClient.logout();
    expect(await mockAuthClient.getSession()).toBeNull();
  });

  it.each(["not json", "null", '{"email":42}', '{"email":""}', "{}"])("ignores invalid stored value %s", async (raw) => {
    localStorage.setItem(SESSION_KEY, raw);
    expect(await mockAuthClient.getSession()).toBeNull();
  });
});
