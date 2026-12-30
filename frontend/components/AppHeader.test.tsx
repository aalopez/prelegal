import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AppHeader from "./AppHeader";
import { fakeAuthClient, location, renderWithProviders, resetNavigation, router } from "./test-utils";

vi.mock("next/navigation", async () => (await import("./test-utils")).navigation);

beforeEach(resetNavigation);

const auth = () => fakeAuthClient({ email: "ann@acme.com" });

describe("AppHeader", () => {
  it("shows the brand, the navigation and the signed-in user", async () => {
    renderWithProviders(<AppHeader />, { auth: auth() });
    expect(screen.getByRole("link", { name: "Prelegal home" })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: /My documents/ })).toHaveAttribute("href", expect.stringMatching(/^\/documents\/?$/));
    expect(await screen.findByText("ann@acme.com")).toBeInTheDocument();
  });

  it("starts a fresh document every time New document is clicked", async () => {
    renderWithProviders(<AppHeader />, { auth: auth() });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /New document/ }));
    await user.click(screen.getByRole("button", { name: /New document/ }));
    const [first, second] = router.push.mock.calls.map(([url]) => url as string);
    expect(first).toMatch(/^\/\?new=\d+$/);
    expect(second).toMatch(/^\/\?new=\d+$/);
  });

  it("marks My documents as the current page there", () => {
    location.pathname = "/documents/";
    renderWithProviders(<AppHeader />, { auth: auth() });
    expect(screen.getByRole("link", { name: /My documents/ })).toHaveAttribute("aria-current", "page");
  });

  it("opens the account menu and closes it with Escape, returning focus to the button", async () => {
    renderWithProviders(<AppHeader />, { auth: auth() });
    const user = userEvent.setup();
    const trigger = await screen.findByRole("button", { name: "Account menu" });
    await user.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Signed in as")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByText("Signed in as")).not.toBeInTheDocument();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).toHaveFocus();
  });

  it("closes the account menu when focus leaves it", async () => {
    renderWithProviders(<><AppHeader /><button>elsewhere</button></>, { auth: auth() });
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Account menu" }));
    await user.tab(); // to Log out, still inside
    expect(screen.getByRole("button", { name: "Log out" })).toHaveFocus();
    await user.tab(); // out of the menu
    expect(screen.queryByText("Signed in as")).not.toBeInTheDocument();
  });
});
