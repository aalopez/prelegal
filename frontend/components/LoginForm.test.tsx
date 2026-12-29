import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockAuthClient } from "@/lib/auth/mockAuthClient";
import LoginForm from "./LoginForm";
import { renderWithAuth, router } from "./test-utils";

vi.mock("next/navigation", async () => {
  const { router } = await import("./test-utils");
  return { useRouter: () => router };
});

beforeEach(() => router.replace.mockReset());

describe("LoginForm", () => {
  it("requires an email and password", () => {
    renderWithAuth(<LoginForm />);
    expect(screen.getByLabelText("Email")).toBeRequired();
    expect(screen.getByLabelText("Email")).toHaveAttribute("type", "email");
    expect(screen.getByLabelText("Password")).toBeRequired();
  });

  it("signs in with any credentials and goes to the app", async () => {
    const user = userEvent.setup();
    renderWithAuth(<LoginForm />);
    await user.type(screen.getByLabelText("Email"), "ann@acme.com");
    await user.type(screen.getByLabelText("Password"), "anything");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"));
    expect(await mockAuthClient.getSession()).toEqual({ email: "ann@acme.com" });
  });

  it("does not submit with empty fields", async () => {
    const user = userEvent.setup();
    renderWithAuth(<LoginForm />);
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await mockAuthClient.getSession()).toBeNull();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("sends already signed-in users to the app", async () => {
    await mockAuthClient.login("ann@acme.com", "x");
    renderWithAuth(<LoginForm />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"));
  });
});
