import { render, screen } from "@testing-library/react";
import type { AdminSnapshot } from "@weeklyreport/shared";
import { describe, expect, it } from "vitest";

import { SetupSteps } from "./setup-steps";

const EMPTY: AdminSnapshot = {
  users: [],
  groups: [],
  projects: [],
  periods: [],
  reminderRules: [],
  reminderExecutions: [],
  policies: [],
};

function reporter(isActive: boolean) {
  return { role: "lead", isActive } as AdminSnapshot["users"][number];
}
const GROUP = { id: "group-1" } as AdminSnapshot["groups"][number];
const PRODUCT = { id: "product-1" } as AdminSnapshot["projects"][number];
const PERIOD = { id: "period-1" } as AdminSnapshot["periods"][number];

function currentStep() {
  return screen
    .getAllByRole("listitem")
    .find((item) => item.getAttribute("aria-current") === "step");
}

describe("SetupSteps", () => {
  it("starts with the group and links every step to its section", () => {
    render(<SetupSteps snapshot={EMPTY} />);

    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/admin?tab=groups",
      "/admin?tab=users",
      "/admin?tab=products",
      "/admin?tab=periods",
    ]);
    expect(currentStep()).toHaveTextContent("Create a group");
  });

  it("shows completion progress and the reason for each step with the next action primary", () => {
    render(<SetupSteps snapshot={{ ...EMPTY, groups: [GROUP] }} />);
    expect(screen.getByText("Done 1 of 4")).toBeVisible();
    expect(screen.getByRole("link", { name: "Add people and assign Reporters" })).toHaveAttribute(
      "data-variant",
      "default",
    );
    expect(screen.getByText("A group brings report participants together.")).toBeVisible();
    expect(screen.getByText("Reporters fill in weekly reports.")).toBeVisible();
    expect(screen.getByText("The report shows a status for each product.")).toBeVisible();
    expect(
      screen.getByText("A period is the reporting week; Reporters can fill in their reports."),
    ).toBeVisible();
  });

  it("shows the active tab as You are here without a self-link and keeps row alignment", () => {
    render(<SetupSteps snapshot={{ ...EMPTY, groups: [GROUP] }} activeTab="users" />);
    const step = currentStep();
    expect(step).toHaveTextContent("You are here");
    expect(step?.querySelector("a")).toBeNull();
    expect(step?.querySelector("svg")).toBeInTheDocument();
    expect(step?.querySelector("[data-setup-title]")?.parentElement).toHaveClass("gap-2");
    expect(step?.querySelector("[data-setup-title]")).toHaveClass("flex-col", "items-start");
    expect(screen.getByText("Add people and assign Reporters")).toHaveClass(
      "min-h-(--touch-target-min)",
      "items-center",
    );
    expect(screen.getByRole("list")).toHaveClass("space-y-4");
    expect(screen.getByRole("link", { name: "Add a period" })).toHaveAttribute(
      "href",
      "/admin?tab=periods",
    );
  });

  it("does not count an inactive Reporter", () => {
    render(<SetupSteps snapshot={{ ...EMPTY, groups: [GROUP], users: [reporter(false)] }} />);

    expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("Create a group, done");
    expect(screen.queryByRole("link", { name: /create a group/i })).toBeNull();
    expect(currentStep()).toHaveTextContent("Add people and assign Reporters");
  });

  it("does not count an archived group or product", () => {
    render(
      <SetupSteps
        snapshot={{
          ...EMPTY,
          groups: [{ ...GROUP, archived: true }],
          users: [reporter(true)],
          projects: [{ ...PRODUCT, archived: true }],
          periods: [PERIOD],
        }}
      />,
    );

    expect(currentStep()).toHaveTextContent("Create a group");
    expect(screen.queryByRole("link", { name: /product.*, done/i })).toBeNull();
  });

  it("leaves once everything exists", () => {
    const { container } = render(
      <SetupSteps
        snapshot={{
          ...EMPTY,
          groups: [GROUP],
          users: [reporter(true)],
          projects: [PRODUCT],
          periods: [PERIOD],
        }}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
