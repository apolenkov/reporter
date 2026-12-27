import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { LeadOpenWorkHistoryOccurrence, ReportSectionReadModel } from "@weeklyreport/shared";
import { afterEach, expect, it, vi } from "vitest";

import { makeReportSectionFixture } from "../../../../../../test-utils/report-section-fixtures";
import { projectStatusOverview } from "../../../../../report-sections";
import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import { PROJECT_ID, REPORT_ID, Wrapper } from "../tests/lead-status-overview.fixtures";
import { GuidedCarryStep } from "./guided-carry-step";
import { useGuidedWeeklyFlow } from "./use-guided-weekly-flow";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => vi.unstubAllGlobals());

function realisticSaveDraft(savedPayloads: unknown[]) {
  return (input: unknown, current: ReportSectionReadModel) => {
    savedPayloads.push(input);
    const body = input as {
      version: number;
      items: ReportSectionReadModel["items"];
    };
    const items = body.items
      .map((item) => ({
        ...item,
        id: crypto.randomUUID(),
        stableId: item.stableId ?? crypto.randomUUID(),
      }))
      .toSorted((left, right) => left.stableId.localeCompare(right.stableId));
    return Promise.resolve({
      ...current,
      version: body.version + 1,
      items,
      foreignItems: [],
      foreignRisks: [],
      foreignDecisions: [],
    });
  };
}

function carryRow(carryStep: HTMLElement, text: string): HTMLElement {
  const row = within(carryStep).getByText(text).closest<HTMLElement>("li");
  if (!row) throw new Error(`Expected carry row for ${text}`);
  return row;
}

it("refuses to remap missing stages during carry and disables ineligible items with a reason", async () => {
  const user = userEvent.setup();
  const savedPayloads: unknown[] = [];
  const testingPrior: ReportSectionReadModel["items"][number] = {
    id: "a0000000-0000-4000-8000-000000000171",
    stableId: "a0000000-0000-4000-8000-000000000172",
    projectId: PROJECT_ID,
    activityId: null,
    type: "current",
    text: "Run end-to-end payment regression",
    tag: "delivery",
    workflowStatus: "in_progress",
    carriedOver: false,
    stageNames: ["Testing"],
  };
  const devOpenWork: LeadOpenWorkHistoryOccurrence = {
    source: "published",
    reportId: "a0000000-0000-4000-8000-000000000183",
    reportSectionId: "a0000000-0000-4000-8000-000000000184",
    periodStart: new Date("2026-08-17T00:00:00.000Z"),
    periodEnd: new Date("2026-08-23T00:00:00.000Z"),
    parent: { kind: "product", id: PROJECT_ID, name: "Payments" },
    item: {
      id: "a0000000-0000-4000-8000-000000000181",
      stableId: "a0000000-0000-4000-8000-000000000182",
      projectId: PROJECT_ID,
      activityId: null,
      type: "next",
      text: "Harden payout webhook retries",
      tag: "delivery",
      workflowStatus: "postponed",
      carriedOver: false,
      pausedReason: null,
      stageNames: ["Development"],
    },
  };

  render(
    <Wrapper
      predecessorItem={testingPrior}
      openWork={[devOpenWork]}
      saveDraft={realisticSaveDraft(savedPayloads)}
    >
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );

  const carryStep = await screen.findByTestId("guided-carry-step");
  expect(await within(carryStep).findByText("Harden payout webhook retries")).toBeVisible();
  expect(within(carryStep).getByText("Testing is not in your stages this week")).toBeVisible();
  const ineligibleRow = carryRow(carryStep, "Run end-to-end payment regression");
  const ineligibleGroup = within(ineligibleRow).getByRole("group", {
    name: "Destination: Run end-to-end payment regression",
  });
  for (const name of ["This week", "Next week", "Pause"]) {
    expect(within(ineligibleGroup).getByRole("button", { name })).toBeDisabled();
  }

  const eligibleRow = carryRow(carryStep, "Harden payout webhook retries");
  const eligibleGroup = within(eligibleRow).getByRole("group", {
    name: "Destination: Harden payout webhook retries",
  });
  await user.click(within(eligibleGroup).getByRole("button", { name: "This week" }));
  await user.click(within(carryStep).getByRole("button", { name: "Apply" }));

  await waitFor(() => {
    expect(within(carryStep).getByTestId("guided-carried-summary")).toBeVisible();
  });
  const lastSaved = savedPayloads.at(-1) as {
    items: { stableId?: string; text: string; stageNames: string[] }[];
  };
  expect(lastSaved.items.some((entry) => entry.stableId === devOpenWork.item.stableId)).toBe(true);
  expect(lastSaved.items.some((entry) => entry.stableId === testingPrior.stableId)).toBe(false);
  expect(within(carryStep).getByText("Run end-to-end payment regression")).toBeVisible();
});

const MIXED_DEV_STAGE = {
  stageId: "a0000000-0000-4000-8000-000000000003",
  stageName: "Development",
  sortOrder: 0,
  status: "green" as const,
};
const MIXED_TEST_STAGE = {
  stageId: "a0000000-0000-4000-8000-000000000004",
  stageName: "Testing",
  sortOrder: 1,
  status: "green" as const,
};
const MIXED_PROJECT = {
  projectId: PROJECT_ID,
  projectName: "Payments",
  trafficLight: "green" as const,
};
const MIXED_PREDECESSOR_ID = "a0000000-0000-4000-8000-000000000008";
const MIXED_MODEL_SECTION = makeReportSectionFixture({
  reportId: REPORT_ID,
  projects: [{ ...MIXED_PROJECT, ownedStages: [MIXED_DEV_STAGE, MIXED_TEST_STAGE] }],
});
const MIXED_EDITOR_SECTION = makeReportSectionFixture({
  reportId: REPORT_ID,
  projects: [{ ...MIXED_PROJECT, ownedStages: [MIXED_DEV_STAGE] }],
});
const MIXED_PREVIOUS = {
  ...makeReportSectionFixture({
    reportId: MIXED_PREDECESSOR_ID,
    projects: [{ ...MIXED_PROJECT, ownedStages: [MIXED_DEV_STAGE, MIXED_TEST_STAGE] }],
    items: [
      {
        id: "a0000000-0000-4000-8000-000000000171",
        stableId: "stable-dev",
        projectId: PROJECT_ID,
        activityId: null,
        type: "current",
        text: "Keep dev task",
        tag: "delivery",
        workflowStatus: "in_progress",
        carriedOver: false,
        stageNames: ["Development"],
      },
      {
        id: "a0000000-0000-4000-8000-000000000172",
        stableId: "stable-testing",
        projectId: PROJECT_ID,
        activityId: null,
        type: "current",
        text: "Blocked testing task",
        tag: "delivery",
        workflowStatus: "in_progress",
        carriedOver: false,
        stageNames: ["Testing"],
      },
    ],
  }),
  status: "submitted" as const,
};
const MIXED_MODEL = projectStatusOverview(
  {
    current: {
      reportId: REPORT_ID,
      periodStart: new Date("2026-08-31T00:00:00.000Z"),
      periodEnd: new Date("2026-09-06T00:00:00.000Z"),
      section: MIXED_MODEL_SECTION,
    },
    predecessor: {
      availability: "available",
      source: "submitted",
      reportId: MIXED_PREDECESSOR_ID,
      periodStart: new Date("2026-08-24T00:00:00.000Z"),
      periodEnd: new Date("2026-08-30T00:00:00.000Z"),
      section: MIXED_PREVIOUS,
    },
  },
  { currentItemsEditable: true },
);
const MIXED_EDITOR = {
  draft: { section: MIXED_EDITOR_SECTION },
  view: {
    viewModel: {
      currentUser: { name: "Test Lead" },
      products: [{ id: PROJECT_ID, name: "Payments" }],
      activityOptions: [],
      ownCurrentWeekItems: [],
      ownNextWeekItems: [],
    },
  },
} as unknown as NonNullable<Parameters<typeof useGuidedWeeklyFlow>[0]["editor"]>;
const commitMixedBatch = vi.fn<(change: unknown) => Promise<boolean>>(() => Promise.resolve(true));

function MixedBatchCarryScreen() {
  const flow = useGuidedWeeklyFlow({
    reportId: REPORT_ID,
    editor: MIXED_EDITOR,
    model: MIXED_MODEL,
    openWorkItems: [],
    pendingInput: false,
    writeFormOpen: false,
    writeWithUndo: () => Promise.resolve(true),
    commitBatch: commitMixedBatch,
  });
  return (
    <GuidedCarryStep
      candidates={flow.candidates}
      carriedItems={flow.carriedItems}
      choices={flow.choices}
      pauseReasons={flow.pauseReasons}
      pauseReasonsChecked={flow.pauseReasonsChecked}
      failureMessage={flow.applyFailureMessage}
      tally={flow.tally}
      pendingCount={flow.pendingCount}
      selectedIds={flow.selectedIds}
      selectionCount={flow.selectionCount}
      allMarkableSelected={flow.allMarkableSelected}
      busy={flow.carryBusy}
      actionsDisabled={false}
      onChoose={flow.choose}
      onPauseReason={flow.setPauseReason}
      onToggleSelected={flow.toggleSelected}
      onSelectAllRows={flow.selectAllRows}
      onChooseForSelected={flow.chooseForSelected}
      onApply={flow.applyDestinations}
      onVerdict={() => Promise.resolve(null)}
      onKeptNext={flow.markKeptNext}
      onOpenWork={() => undefined}
      onContinue={() => undefined}
    />
  );
}

it("clears batch carry choice only for written candidates when a mixed batch saves partially", async () => {
  const user = userEvent.setup();
  commitMixedBatch.mockClear();
  render(<MixedBatchCarryScreen />);
  const carryStep = await screen.findByTestId("guided-carry-step");
  expect(await within(carryStep).findByText("Keep dev task")).toBeVisible();
  for (const text of ["Keep dev task", "Blocked testing task"]) {
    const group = within(carryRow(carryStep, text)).getByRole("group", {
      name: `Destination: ${text}`,
    });
    await user.click(within(group).getByRole("button", { name: "This week" }));
  }
  await user.click(within(carryStep).getByRole("button", { name: "Apply" }));
  const failures = await within(carryStep).findByTestId("guided-carry-failures");
  expect(failures).toHaveTextContent("Blocked testing task");
  expect(failures).toHaveTextContent("no matching stage or product");
  expect(
    within(carryRow(carryStep, "Keep dev task")).getByRole("button", { name: "This week" }),
  ).toHaveAttribute("aria-pressed", "false");
  expect(
    within(carryRow(carryStep, "Blocked testing task")).getByRole("button", { name: "This week" }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(commitMixedBatch).toHaveBeenCalledOnce();
  const payload = JSON.stringify(commitMixedBatch.mock.calls[0]?.[0]);
  expect(payload).toContain("Keep dev task");
  expect(payload).not.toContain("Blocked testing task");
});

it("refuses paste Undo when any pasted row has an unsent discussion reply", async () => {
  const user = userEvent.setup();
  const baseSave = realisticSaveDraft([]);
  render(
    <Wrapper
      saveDraft={async (input, current) => {
        const next = await baseSave(input, current);
        return {
          ...next,
          items: next.items.map((item) =>
            item.text === "Alpha billing task"
              ? {
                  ...item,
                  comments: [
                    {
                      id: "a0000000-0000-4000-8000-000000000298",
                      reviewerId: "a0000000-0000-4000-8000-000000000099",
                      reviewerName: "Head",
                      text: "Clarify scope",
                      createdAt: new Date("2026-08-31T00:00:00Z"),
                    },
                  ],
                }
              : item,
          ),
        };
      }}
    >
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );

  const input = await screen.findByRole("textbox", {
    name: "Add what happened — Payments, This week",
  });
  fireEvent.paste(input, {
    clipboardData: {
      getData: () => "Alpha billing task\nBeta retry policy",
    },
  });

  expect(await screen.findByText("Alpha billing task")).toBeVisible();
  expect(screen.getByText("Beta retry policy")).toBeVisible();

  await user.click(screen.getByRole("button", { name: "1 comment: Alpha billing task" }));
  const replyBox = await screen.findByLabelText(/Reply to/);
  await user.type(replyBox, "Will share details shortly");
  await user.click(screen.getByRole("button", { name: "Close comments" }));

  await user.click(screen.getByTestId("overview-undo-btn"));

  expect(
    screen.getByRole("button", { name: "Alpha billing task: Edit text, This week" }),
  ).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Beta retry policy: Edit text, This week" }),
  ).toBeVisible();
  expect(screen.getByTestId("overview-undo-btn")).toBeVisible();

  await user.click(screen.getByRole("button", { name: "1 comment: Alpha billing task" }));
  await user.clear(await screen.findByLabelText(/Reply to/));
  await user.click(screen.getByRole("button", { name: "Close comments" }));

  await user.click(screen.getByTestId("overview-undo-btn"));
  await waitFor(() => {
    expect(
      screen.queryByRole("button", { name: "Alpha billing task: Edit text, This week" }),
    ).toBeNull();
  });
  expect(
    screen.queryByRole("button", { name: "Beta retry policy: Edit text, This week" }),
  ).toBeNull();
});

it("keeps carried older open-work items visible in Step 1 carried summary after reopening the report", async () => {
  const user = userEvent.setup();
  const carriedOlderOpenWork: LeadOpenWorkHistoryOccurrence = {
    source: "published",
    reportId: "a0000000-0000-4000-8000-000000000383",
    reportSectionId: "a0000000-0000-4000-8000-000000000384",
    periodStart: new Date("2026-08-10T00:00:00.000Z"),
    periodEnd: new Date("2026-08-16T00:00:00.000Z"),
    parent: { kind: "product", id: PROJECT_ID, name: "Payments" },
    item: {
      id: "a0000000-0000-4000-8000-000000000381",
      stableId: "a0000000-0000-4000-8000-000000000011",
      projectId: PROJECT_ID,
      activityId: null,
      type: "current",
      text: "Current work",
      tag: "delivery",
      workflowStatus: "paused",
      carriedOver: false,
      pausedReason: "Waiting on partner sandbox",
      stageNames: ["Development"],
    },
  };

  render(
    <Wrapper openWork={[carriedOlderOpenWork]}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );

  await screen.findByRole("navigation", { name: "Weekly report steps" });
  await user.click(screen.getByRole("button", { name: /^Last week/ }));

  const carryStep = await screen.findByTestId("guided-carry-step");
  const summary = await within(carryStep).findByTestId(
    "guided-carried-summary",
    {},
    { timeout: 1500 },
  );
  expect(within(summary).getByText("Current work")).toBeVisible();
  expect(within(summary).getByText("In This week")).toBeVisible();
});

it("shows the same statuses and stage details in Review and after submission", async () => {
  const user = userEvent.setup();
  const draft = render(
    <Wrapper unsetAnalyticsStatus coveringRisk>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await screen.findByRole("navigation", { name: "Weekly report steps" });
  await user.click(screen.getByRole("button", { name: "Review" }));
  const preview = await screen.findByTestId("guided-preview-step");
  const card = (root: HTMLElement, name: string) =>
    within(root).getByRole("article", { name: `Product ${name}` });
  const snapshot = (root: HTMLElement) => {
    const analytics = card(root, "Analytics");
    const payments = card(root, "Payments");
    return {
      product: within(analytics).queryByText("On track")?.textContent,
      risk: within(payments).queryByText("Blocked")?.textContent,
      showsStages: analytics.textContent.includes("Analysis"),
      missing: analytics.textContent.includes("No status"),
    };
  };
  const before = snapshot(preview);
  draft.unmount();
  render(
    <Wrapper submitted coveringRisk>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await screen.findByRole("article", { name: "Product Analytics" });
  const sent = snapshot(document.body);
  expect(sent).toEqual({
    product: "On track",
    risk: "Blocked",
    showsStages: false,
    missing: false,
  });
  expect(before).toEqual(sent);
});
