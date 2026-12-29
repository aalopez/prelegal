import { render } from "@testing-library/react";
import { vi } from "vitest";
import { AuthProvider } from "@/lib/auth/AuthProvider";

/** Use with: vi.mock("next/navigation", () => ({ useRouter: () => router })) */
export const router = { replace: vi.fn(), push: vi.fn() };

export function renderWithAuth(ui: React.ReactElement) {
  return render(<AuthProvider>{ui}</AuthProvider>);
}
