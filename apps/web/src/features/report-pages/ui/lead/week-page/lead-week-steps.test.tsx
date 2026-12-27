// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { LeadWeekSteps, type LeadWeekStepsProps } from "./lead-week-steps";

function renderSteps(props: Partial<LeadWeekStepsProps> = {}) {
  const onSelectStep = vi.fn();
  render(
    <LeadWeekSteps
      activeStep="write"
      openCarryCount={5}
      carriedCount={0}
      currentCount={7}
      nextCount={4}
      blockerCount={0}
      disabled={false}
      onSelectStep={onSelectStep}
      {...props}
    />,
  );
  return onSelectStep;
}

const tab = (name: string) => screen.getByRole("button", { name });

describe("lead week steps", () => {
  it("names the tabs, marks the current one and describes the counters", () => {
    renderSteps();

    expect(screen.getByRole("navigation", { name: "Weekly report steps" })).toBeInTheDocument();
    expect(tab("This and next")).toHaveAttribute("aria-current", "step");
    expect(tab("This and next").closest("ol")).toHaveClass("gap-x-2", "md:gap-x-5", "flex-wrap");
    expect(tab("This and next")).toHaveAccessibleDescription(/7 this week · 4 planned/u);
    expect(tab("Last week")).toHaveAccessibleDescription(/5 open/u);
    expect(tab("Last week")).toHaveTextContent("5");
    expect(tab("Review")).toHaveAccessibleDescription(/Ready/u);
  });

  it("shows a number only above zero", () => {
    renderSteps({ openCarryCount: 0, blockerCount: 2 });

    expect(tab("Last week")).not.toHaveTextContent(/\d/u);
    expect(tab("Review")).toHaveTextContent("2");
    expect(tab("Review")).toHaveAccessibleDescription(/2 to fix/u);
  });

  it("selects a step from the keyboard", async () => {
    const onSelectStep = renderSteps();

    await userEvent.tab();
    await userEvent.keyboard("{Enter}");

    expect(onSelectStep).toHaveBeenCalledWith("carry");
  });

  it("locks the other tabs while input is unfinished", () => {
    renderSteps({ disabled: true });

    expect(tab("Last week")).toBeDisabled();
    expect(tab("Review")).toBeDisabled();
    expect(tab("This and next")).toBeEnabled();
  });
});
