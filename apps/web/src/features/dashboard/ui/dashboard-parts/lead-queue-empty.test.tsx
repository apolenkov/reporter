import { render, screen } from "@testing-library/react";
import type { Role } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { useOpenSetupStep } from "../../../../shared/hooks/query/use-open-setup-step";
import { SessionContext } from "../../../../shared/lib/auth/session-provider";
import { EmptyQueue } from "./lead-queue-empty";

vi.mock("../../../../shared/hooks/query/use-open-setup-step", () => ({
  useOpenSetupStep: vi.fn(),
}));

function renderFor(role: Role) {
  render(
    <SessionContext.Provider
      value={{
        user: { id: "user-1", name: "Reader", email: "reader@example.com", role },
        organization: null,
        isLoading: false,
        isAuthenticated: true,
      }}
    >
      <EmptyQueue allSubmitted={false} />
    </SessionContext.Provider>,
  );
}

describe("EmptyQueue", () => {
  it("tells a Head to wait for an Admin", () => {
    renderFor("head");

    expect(screen.getByText("Wait for an Admin to add reporters.")).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("links an Admin to the open step", () => {
    vi.mocked(useOpenSetupStep).mockReturnValue({ isPending: false, step: "users" });
    renderFor("admin");

    expect(screen.getByRole("link", { name: "Add people and assign Reporters" })).toHaveAttribute(
      "href",
      "/admin?tab=users",
    );
  });

  it("repeats no step to an Admin who has done them all", () => {
    vi.mocked(useOpenSetupStep).mockReturnValue({ isPending: false, step: undefined });
    renderFor("admin");

    expect(screen.queryByRole("link")).toBeNull();
  });
});
