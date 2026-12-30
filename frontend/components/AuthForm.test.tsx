// In tests next/link drops the trailing slash that the static build (trailingSlash) adds.
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AuthForm from "./AuthForm";
import { fakeAuthClient, renderWithProviders, resetNavigation, router } from "./test-utils";

vi.mock("next/navigation", async () => (await import("./test-utils")).navigation);

beforeEach(resetNavigation);

async function fill(email: string, password: string) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText("Email"), email);
  await user.type(screen.getByLabelText("Password"), password);
  return user;
}

describe("AuthForm (sign in)", () => {
  it("requires an email and password", () => {
    renderWithProviders(<AuthForm mode="login" />);
    expect(screen.getByLabelText("Email")).toBeRequired();
    expect(screen.getByLabelText("Email")).toHaveAttribute("type", "email");
    expect(screen.getByLabelText("Password")).toBeRequired();
    expect(screen.getByLabelText("Password")).toHaveAttribute("autocomplete", "current-password");
    expect(screen.getByRole("link", { name: "Create an account" })).toHaveAttribute("href", expect.stringMatching(/^\/signup\/?$/));
  });

  it("signs in a registered user and goes to the app", async () => {
    const auth = fakeAuthClient();
    auth.accounts.set("ann@acme.com", "password1");
    renderWithProviders(<AuthForm mode="login" />, { auth });
    const user = await fill("ann@acme.com", "password1");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"));
  });

  it("shows the error for wrong credentials and stays put", async () => {
    renderWithProviders(<AuthForm mode="login" />);
    const user = await fill("ann@acme.com", "wrong-pass");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Incorrect email or password.");
    expect(router.replace).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
  });

  it("does not submit with empty fields", async () => {
    const auth = fakeAuthClient();
    renderWithProviders(<AuthForm mode="login" />, { auth });
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(auth.login).not.toHaveBeenCalled();
  });

  it("sends already signed-in users to the app", async () => {
    renderWithProviders(<AuthForm mode="login" />, { auth: fakeAuthClient({ email: "ann@acme.com" }) });
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"));
  });
});

describe("AuthForm (sign up)", () => {
  it("asks for a new password of at least 8 characters", () => {
    renderWithProviders(<AuthForm mode="signup" />);
    const password = screen.getByLabelText("Password");
    expect(password).toHaveAttribute("minlength", "8");
    expect(password).toHaveAttribute("autocomplete", "new-password");
    expect(password).toHaveAccessibleDescription("At least 8 characters.");
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", expect.stringMatching(/^\/login\/?$/));
  });

  it("creates the account and goes to the app", async () => {
    const auth = fakeAuthClient();
    renderWithProviders(<AuthForm mode="signup" />, { auth });
    const user = await fill("new@acme.com", "password1");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/"));
    expect(auth.signup).toHaveBeenCalledWith("new@acme.com", "password1");
  });

  it("explains when the email is already registered", async () => {
    const auth = fakeAuthClient();
    auth.accounts.set("ann@acme.com", "password1");
    renderWithProviders(<AuthForm mode="signup" />, { auth });
    const user = await fill("ann@acme.com", "password2");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("already exists");
  });
});
