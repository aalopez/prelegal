import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockAuthClient } from "@/lib/auth/mockAuthClient";
import RequireAuth from "./RequireAuth";
import AppHeader from "./AppHeader";
import { renderWithAuth, router } from "./test-utils";

vi.mock("next/navigation", async () => {
  const { router } = await import("./test-utils");
  return { useRouter: () => router };
});

beforeEach(() => router.replace.mockReset());

describe("RequireAuth", () => {
  it("redirects anonymous users to the login page without rendering content", async () => {
    renderWithAuth(<RequireAuth><p>secret</p></RequireAuth>);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login/"));
    expect(screen.queryByText("secret")).toBeNull();
  });

  it("renders content for signed-in users", async () => {
    await mockAuthClient.login("ann@acme.com", "x");
    renderWithAuth(<RequireAuth><p>secret</p></RequireAuth>);
    expect(await screen.findByText("secret")).toBeInTheDocument();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("shows a loading state before the session is known", () => {
    renderWithAuth(<RequireAuth><p>secret</p></RequireAuth>);
    expect(screen.getByText("Loading…")).toBeInTheDocument();
    expect(screen.queryByText("secret")).toBeNull();
  });

  it("redirects after logging out from the header", async () => {
    await mockAuthClient.login("ann@acme.com", "x");
    renderWithAuth(<RequireAuth><AppHeader /><p>secret</p></RequireAuth>);
    await userEvent.click(await screen.findByRole("button", { name: "Log out" }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login/"));
    expect(screen.queryByText("secret")).toBeNull();
    expect(await mockAuthClient.getSession()).toBeNull();
  });
});
