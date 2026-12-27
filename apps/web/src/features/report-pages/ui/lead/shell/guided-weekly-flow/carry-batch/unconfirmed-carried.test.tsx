import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { expect, it, vi } from "vitest";

import { LeadForm } from "../../lead-form-unfinished-save/lead-form";
import { CARRY_ITEM, carryRow, queryAnswerFields } from "../../tests/guided-carry.fixtures";
import { REPORT_ID, Wrapper } from "../../tests/lead-status-overview.fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const STORED_CARRIED: ReportSectionReadModel["items"][number] = {
  ...CARRY_ITEM,
  id: "a0000000-0000-4000-8000-000000000076",
  carriedOver: true,
};

async function openCarryStep(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  await screen.findByRole("navigation", { name: "Weekly report steps" });
  await user.click(screen.getByRole("button", { name: /^Last week/ }));
  return screen.findByTestId("guided-carry-step");
}

it("shows this week's text and progress of a carried record, not last week's", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper
      predecessorItem={{ ...CARRY_ITEM, text: "Old result", workflowStatus: "planned" }}
      additionalItems={[STORED_CARRIED]}
    >
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const carryStep = await openCarryStep(user);
  const row = carryRow(carryStep, CARRY_ITEM.text);
  expect(within(row).getByText("In progress")).toBeVisible();
  expect(within(carryStep).queryByText("Old result")).toBeNull();
});

it("does not offer a carried record that already has a second row next week", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper
      predecessorItem={CARRY_ITEM}
      additionalItems={[
        STORED_CARRIED,
        { ...STORED_CARRIED, id: "a0000000-0000-4000-8000-000000000079", type: "next" },
      ]}
    >
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const carryStep = await openCarryStep(user);
  expect(within(carryStep).getByTestId("guided-carried-summary")).toBeVisible();
  expect(queryAnswerFields()).toHaveLength(0);
});

it.each([
  { status: "done" as const },
  { status: "paused" as const, pausedReason: "Waiting on vendor" },
  { nextStepText: "Plan the rollout" },
  { carriedOver: false },
])("does not offer a carried record the lead already decided: %o", async (decided) => {
  const { status, ...fields } = { status: "in_progress" as const, ...decided };
  const user = userEvent.setup();
  render(
    <Wrapper
      predecessorItem={CARRY_ITEM}
      additionalItems={[{ ...STORED_CARRIED, ...fields, workflowStatus: status }]}
    >
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const carryStep = await openCarryStep(user);
  expect(within(carryStep).getByTestId("guided-carried-summary")).toBeVisible();
  expect(queryAnswerFields()).toHaveLength(0);
});
