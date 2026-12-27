import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { expect, it, vi } from "vitest";

import { LeadForm } from "../../lead-form-unfinished-save/lead-form";
import { carryRow } from "../../tests/guided-carry.fixtures";
import { PROJECT_ID, REPORT_ID, Wrapper } from "../../tests/lead-status-overview.fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const UNFINISHED_ITEM: ReportSectionReadModel["items"][number] = {
  id: "a0000000-0000-4000-8000-000000000071",
  stableId: "a0000000-0000-4000-8000-000000000072",
  projectId: PROJECT_ID,
  activityId: null,
  type: "current",
  text: "Finish gateway migration",
  tag: "delivery",
  workflowStatus: "in_progress",
  carriedOver: false,
  stageNames: ["Development"],
};

// A planned item still awaiting its outcome lands in the prior-plan group.
const PRIOR_PLAN: ReportSectionReadModel["items"][number] = {
  id: "a0000000-0000-4000-8000-000000000471",
  stableId: "a0000000-0000-4000-8000-000000000013",
  projectId: PROJECT_ID,
  activityId: null,
  type: "next",
  text: "Next work",
  tag: "delivery",
  workflowStatus: "planned",
  carriedOver: false,
  stageNames: ["Development"],
};

function realisticSaveDraft(savedPayloads: unknown[]) {
  return (input: unknown, current: ReportSectionReadModel) => {
    savedPayloads.push(input);
    const body = input as { version: number; items: ReportSectionReadModel["items"] };
    const items = body.items.map((item) => ({
      ...item,
      id: crypto.randomUUID(),
      stableId: item.stableId ?? crypto.randomUUID(),
    }));
    return Promise.resolve({ ...current, version: body.version + 1, items });
  };
}

it("captions the outcome rows apart from the destination rows", async () => {
  render(
    <Wrapper predecessorItems={[UNFINISHED_ITEM, PRIOR_PLAN]}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const carryStep = await screen.findByTestId("guided-carry-step");

  const outcomeHeading = within(carryStep).getByRole("heading", {
    name: "Outcome of last week's plans",
  });
  const destinationHeading = within(carryStep).getByRole("heading", {
    name: "Where to carry",
  });
  expect(outcomeHeading).toBeVisible();
  expect(destinationHeading).toBeVisible();

  const outcomeList = within(carryStep).getByRole("list", {
    name: "Prior plans awaiting an outcome",
  });
  const destinationList = within(carryStep).getByRole("list", {
    name: "Unfinished items from last week",
  });
  expect(within(outcomeList).getByText("Next work")).toBeVisible();
  const group = within(outcomeList).getByRole("group");
  expect(group.parentElement).toHaveClass("max-w-full");
  expect(group.querySelector(":scope > div")).toHaveClass("flex-wrap");
  expect(group.parentElement?.parentElement).toHaveClass(
    "sm:w-64",
    "lg:w-max",
    "lg:[&_[role=alert]]:[contain:inline-size]",
    "lg:[&_[role=group]>div]:flex-nowrap",
  );
  expect(within(destinationList).getByText("Finish gateway migration")).toBeVisible();
  for (const list of [outcomeList, destinationList]) {
    const facts = list.querySelector("p.flex-wrap");
    expect(facts).toHaveClass("gap-1");
    const parts = Array.from(facts?.children ?? []);
    expect(parts.length).toBeGreaterThan(2);
    for (const part of parts.slice(0, -1)) expect(part.textContent).toMatch(/\u00A0·$/u);
    expect(parts.at(-1)).toHaveClass("text-nowrap");
    expect(parts.at(-1)?.textContent).not.toContain("·");
  }
  // Only rows that choose a destination can be marked for the shared decision.
  expect(within(outcomeList).queryAllByRole("checkbox")).toHaveLength(0);
  expect(
    within(destinationList).getByRole("checkbox", { name: "Mark: Finish gateway migration" }),
  ).toBeVisible();
});

it("counts the waiting choices beside Apply until they are applied", async () => {
  const user = userEvent.setup();
  const savedPayloads: unknown[] = [];
  render(
    <Wrapper predecessorItem={UNFINISHED_ITEM} saveDraft={realisticSaveDraft(savedPayloads)}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const carryStep = await screen.findByTestId("guided-carry-step");
  expect(within(carryStep).queryByTestId("guided-apply-count")).toBeNull();
  expect(within(carryStep).getByText(/nothing moves until then/i)).toBeVisible();

  const row = carryRow(carryStep, "Finish gateway migration");
  const group = within(row).getByRole("group", { name: "Destination: Finish gateway migration" });
  expect(group.parentElement).toHaveClass(
    "flex-wrap",
    "lg:flex-nowrap",
    "lg:[&_[role=group]]:flex-nowrap",
  );
  expect(group.parentElement?.parentElement).toHaveClass("sm:w-64", "lg:w-max");
  await user.click(within(group).getByRole("button", { name: "This week" }));

  expect(within(carryStep).getByTestId("guided-apply-count")).toHaveTextContent("1 selected");
  expect(within(carryStep).getByTestId("guided-carry-tally").textContent).toContain("\u00A0· ");

  await user.click(within(carryStep).getByRole("button", { name: "Apply" }));
  await waitFor(() => {
    expect(within(carryStep).getByTestId("guided-carried-summary")).toBeVisible();
  });
  expect(within(carryStep).queryByTestId("guided-apply-count")).toBeNull();
});

const UNFINISHED_SECOND: ReportSectionReadModel["items"][number] = {
  ...UNFINISHED_ITEM,
  id: "a0000000-0000-4000-8000-000000000075",
  stableId: "a0000000-0000-4000-8000-000000000076",
  text: "Patch the deploy runner",
};

it("gives every marked row one decision, written in one save with one shared undo", async () => {
  const user = userEvent.setup();
  const savedPayloads: unknown[] = [];
  render(
    <Wrapper
      predecessorItems={[UNFINISHED_ITEM, UNFINISHED_SECOND]}
      saveDraft={realisticSaveDraft(savedPayloads)}
    >
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const carryStep = await screen.findByTestId("guided-carry-step");
  const decision = within(carryStep).getByRole("group", {
    name: "One decision for the marked rows",
  });
  expect(decision).toHaveClass("max-sm:contents");
  expect(decision.parentElement).toHaveClass("max-sm:grid", "max-sm:grid-cols-2", "gap-2");
  expect(within(decision).getByRole("button", { name: "Next week" })).toHaveClass("max-sm:w-full");
  // The shared decision sits on the bar from the start, inert until a row is marked.
  expect(within(decision).getByRole("button", { name: "Next week" })).toBeDisabled();

  for (const text of ["Finish gateway migration", "Patch the deploy runner"]) {
    await user.click(
      within(carryRow(carryStep, text)).getByRole("checkbox", { name: `Mark: ${text}` }),
    );
  }
  expect(within(carryStep).getByTestId("guided-marked-count")).toHaveTextContent("2 marked");

  await user.click(within(decision).getByRole("button", { name: "Next week" }));
  for (const text of ["Finish gateway migration", "Patch the deploy runner"]) {
    expect(
      within(carryRow(carryStep, text)).getByRole("button", { name: "Next week" }),
    ).toHaveAttribute("aria-pressed", "true");
  }

  await user.click(within(carryStep).getByRole("button", { name: "Apply" }));
  await waitFor(() => {
    expect(within(carryStep).getByTestId("guided-carried-summary")).toBeVisible();
  });
  // One write for both rows: the header's one Undo reverses the whole batch.
  expect(savedPayloads).toHaveLength(1);
});

it("marks every awaiting row with Select all and clears them with the same box", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper predecessorItems={[UNFINISHED_ITEM, UNFINISHED_SECOND]}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const carryStep = await screen.findByTestId("guided-carry-step");
  const all = within(carryStep).getByRole("checkbox", { name: "Select all" });
  await user.click(all);
  expect(all).toBeChecked();
  expect(within(carryStep).getByTestId("guided-marked-count")).toHaveTextContent("2 marked");
  await user.click(all);
  expect(within(carryStep).getByTestId("guided-marked-count")).toHaveTextContent("0 marked");
});
