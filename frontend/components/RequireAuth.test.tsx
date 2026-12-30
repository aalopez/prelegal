import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AppHeader from "./AppHeader";
import RequireAuth from "./RequireAuth";
import { fakeAuthClient, renderWithProviders, resetNavigation, router } from "./test-utils";

vi.mock("next/navigation", async () => (await import("./test-utils")).navigation);

beforeEach(resetNavigation);

const signedIn = () => fakeAuthClient({ email: "ann@acme.com" });

describe("RequireAuth", () => {
  it("redirects anonymous users to the login page without rendering content", async () => {
    renderWithProviders(<RequireAuth><p>secret</p></RequireAuth>);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login/"));
    expect(screen.queryByText("secret")).toBeNull();
  });

  it("renders content for signed-in users", async () => {
    renderWithProviders(<RequireAuth><p>secret</p></RequireAuth>, { auth: signedIn() });
    expect(await screen.findByText("secret")).toBeInTheDocument();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("shows a loading state before the session is known", () => {
    renderWithProviders(<RequireAuth><p>secret</p></RequireAuth>, { auth: signedIn() });
    expect(screen.getByText("Loading…")).toBeInTheDocument();
    expect(screen.queryByText("secret")).toBeNull();
  });

  it("redirects after logging out from the header", async () => {
    const auth = signedIn();
    renderWithProviders(<RequireAuth><AppHeader /><p>secret</p></RequireAuth>, { auth });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Account menu" }));
    await user.click(screen.getByRole("button", { name: "Log out" }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/login/"));
    expect(screen.queryByText("secret")).toBeNull();
    expect(auth.logout).toHaveBeenCalled();
  });
});
