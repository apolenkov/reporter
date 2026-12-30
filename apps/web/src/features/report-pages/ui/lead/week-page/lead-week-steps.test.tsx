// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen, within } from "@testing-library/react";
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
    expect(tab("This and next").closest("ol")).toHaveClass(
      "max-md:gap-2",
      "md:gap-x-3",
      "max-md:justify-between",
      "flex-wrap",
    );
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

  it("skips disabled steps when tabbing and activates the available step with Enter", async () => {
    const onSelectStep = renderSteps({ disabled: true });

    // Disabled tabs are skipped, so the enabled "write" tab takes the first stop.
    await userEvent.tab();
    expect(tab("This and next")).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(onSelectStep).toHaveBeenCalledWith("write");

    await userEvent.tab();
    expect(tab("Review")).toBeDisabled();
  });

  it("shows both side counters as numbers beside the step words", () => {
    renderSteps({ openCarryCount: 12, blockerCount: 3 });

    expect(tab("Last week")).toHaveTextContent("12");
    expect(tab("Review")).toHaveTextContent("3");
    expect(tab("This and next")).not.toHaveTextContent(/\d/u);
  });

  it("keeps the middle step's short action and the full title as its name", () => {
    renderSteps();

    const short = within(tab("This and next")).getByText("Write");
    expect(short).toHaveAttribute("aria-hidden", "true");
    expect(tab("This and next")).toHaveAccessibleName("This and next");
  });

  it("holds one line without a horizontal scroller", () => {
    renderSteps();

    const list = tab("This and next").closest("ol");
    expect(list).not.toHaveClass("max-md:overflow-x-auto", "max-md:overflow-y-hidden");
    expect(list?.closest("nav")).toHaveClass("lead-week-steps");
  });

  it("locks the other tabs while input is unfinished", () => {
    renderSteps({ disabled: true });

    expect(tab("Last week")).toBeDisabled();
    expect(tab("Review")).toBeDisabled();
    expect(tab("This and next")).toBeEnabled();
  });
});
