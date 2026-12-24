import { fireEvent, render, screen } from "@testing-library/react";
import type { Role } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { useOpenSetupStep } from "../../../../shared/hooks/query/use-open-setup-step";
import { SessionContext } from "../../../../shared/lib/auth/session-provider";
import { EmptyQueue } from "./lead-queue-empty";

vi.mock("../../../../shared/hooks/query/use-open-setup-step", () => ({
  useOpenSetupStep: vi.fn(),
}));

function renderFor(role: Role, queueLoaded = true) {
  render(
    <SessionContext.Provider
      value={{
        user: { id: "user-1", name: "Reader", email: "reader@example.com", role },
        organization: null,
        isLoading: false,
        isAuthenticated: true,
      }}
    >
      <EmptyQueue allSubmitted={false} queueLoaded={queueLoaded} />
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
    vi.mocked(useOpenSetupStep).mockReturnValue({ isUnknown: false, step: "users" });
    renderFor("admin");

    expect(screen.getByRole("link", { name: "Add people and assign Reporters" })).toHaveAttribute(
      "href",
      "/admin?tab=users",
    );
  });

  it.each(["head", "admin"] as const)(
    "claims nothing to a %s before the queue has loaded",
    (role) => {
      vi.mocked(useOpenSetupStep).mockReturnValue({ isUnknown: false, step: "users" });
      renderFor(role, false);

      expect(screen.queryByText("No reporters in the current period.")).toBeNull();
      expect(screen.queryByText("Wait for an Admin to add reporters.")).toBeNull();
      expect(screen.queryByRole("link")).toBeNull();
    },
  );

  it("offers an Admin a retry after the step has failed to load", () => {
    const retry = vi.fn();
    vi.mocked(useOpenSetupStep).mockReturnValue({ isUnknown: true, step: undefined, retry });
    renderFor("admin");

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(retry).toHaveBeenCalledOnce();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("repeats no step to an Admin who has done them all", () => {
    vi.mocked(useOpenSetupStep).mockReturnValue({ isUnknown: false, step: undefined });
    renderFor("admin");

    expect(screen.queryByRole("link")).toBeNull();
  });
});
