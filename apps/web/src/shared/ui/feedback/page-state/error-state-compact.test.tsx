import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ErrorState } from "@weeklyreport/ui/components/ui/data/states";
import { describe, expect, it, vi } from "vitest";

describe("compact ErrorState", () => {
  it("announces the reason and offers the retry and a second way out", async () => {
    const onRetry = vi.fn();
    render(
      <ErrorState
        size="compact"
        description="Administration unavailable"
        title="Could not load the list"
        retryLabel="Load again"
        onRetry={onRetry}
        action={<button type="button">Dismiss</button>}
      />,
    );

    const message = screen.getByText("Administration unavailable").closest(".error-message-text");
    expect(message?.parentElement).toHaveClass("max-w-full", "min-w-0");
    expect(screen.getByRole("alert", { name: "Could not load the list" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Dismiss" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Load again" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("hands the retry button to the caller so it can take focus", () => {
    render(
      <ErrorState
        size="compact"
        title="Could not load more"
        retryRef={(button) => button?.focus()}
        onRetry={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "Retry" })).toHaveFocus();
  });
});
