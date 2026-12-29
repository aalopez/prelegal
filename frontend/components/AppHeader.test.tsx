import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { mockAuthClient } from "@/lib/auth/mockAuthClient";
import AppHeader from "./AppHeader";
import { renderWithAuth } from "./test-utils";

vi.mock("next/navigation", async () => {
  const { router } = await import("./test-utils");
  return { useRouter: () => router };
});

describe("AppHeader", () => {
  it("shows the brand and the signed-in user's email", async () => {
    await mockAuthClient.login("ann@acme.com", "x");
    renderWithAuth(<AppHeader />);
    expect(screen.getByText("Prelegal")).toBeInTheDocument();
    expect(await screen.findByText("ann@acme.com")).toBeInTheDocument();
  });
});
