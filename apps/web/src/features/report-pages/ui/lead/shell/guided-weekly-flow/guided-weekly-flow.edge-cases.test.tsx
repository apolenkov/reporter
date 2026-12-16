import { useQuery } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { LeadOpenWorkHistoryOccurrence, ReportSectionReadModel } from "@weeklyreport/shared";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";

import { useTRPC } from "../../../../../../shared/lib/trpc/trpc-context";
import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import { LeadStatusOverviewContent } from "../lead-section-preview-auth/lead-status-overview-content";
import { PROJECT_ID, REPORT_ID, Wrapper } from "../tests/lead-status-overview.fixtures";
import { useLeadFormEditor } from "../use-lead-form-data/use-lead-form-editor";
import { GuidedCarryStep } from "./guided-carry-step";
import type { CarryCandidate } from "./guided-weekly-model";
import { buildBatchCarryWeekItems } from "./guided-weekly-patches";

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

it("refuses to silently remap missing stages during batch carry and keeps ineligible items unselected with a reason", async () => {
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
  const testingCheckbox = within(carryStep).getByRole("checkbox", {
    name: "Select to carry: Run end-to-end payment regression",
  });
  expect(testingCheckbox).toBeDisabled();
  expect(testingCheckbox).not.toBeChecked();

  await user.click(within(carryStep).getByRole("button", { name: "Select all (1)" }));
  await user.click(within(carryStep).getByRole("button", { name: "Carry to This week (1)" }));
  await user.click(within(carryStep).getByRole("button", { name: "Confirm carry" }));

  await waitFor(() =>
    expect(within(carryStep).getByTestId("guided-carried-summary")).toBeVisible(),
  );
  const lastSaved = savedPayloads.at(-1) as {
    items: { stableId?: string; text: string; stageNames: string[] }[];
  };
  expect(lastSaved.items.some((entry) => entry.stableId === devOpenWork.item.stableId)).toBe(true);
  expect(lastSaved.items.some((entry) => entry.stableId === testingPrior.stableId)).toBe(false);
  expect(within(carryStep).getByText("Run end-to-end payment regression")).toBeVisible();
});

it("clears batch carry selection only for written candidates when a mixed batch saves partially", async () => {
  const user = userEvent.setup();
  const makeCandidate = (stableId: string, text: string, stage: string): CarryCandidate => ({
    id: `last:${stableId}`,
    stableId,
    source: "last-week",
    unitKey: `product:${PROJECT_ID}`,
    unitKind: "product",
    unitId: PROJECT_ID,
    unitName: "Payments",
    periodLabel: "Aug 24–30, 2026",
    text,
    stageNames: [stage],
    workflowStatus: "in_progress",
    pausedReason: null,
    batchEligible: true,
  });
  const written = makeCandidate("stable-dev", "Keep dev task", "Development");
  const skipped = makeCandidate("stable-testing", "Blocked testing task", "Testing");

  render(
    <GuidedCarryStep
      candidates={[written, skipped]}
      carriedItems={[]}
      busy={false}
      actionsDisabled={false}
      onBatchCarry={() => Promise.resolve([written.stableId])}
      onVerdict={() => Promise.resolve(null)}
      onKeptNext={() => undefined}
      onOpenWork={() => undefined}
      onContinue={() => undefined}
    />,
  );

  await user.click(screen.getByRole("button", { name: "Select all (2)" }));
  await user.click(screen.getByRole("button", { name: "Carry to This week (2)" }));
  await user.click(screen.getByRole("button", { name: "Confirm carry" }));

  await waitFor(() =>
    expect(
      screen.getByRole("checkbox", { name: "Select to carry: Keep dev task" }),
    ).not.toBeChecked(),
  );
  expect(
    screen.getByRole("checkbox", { name: "Select to carry: Blocked testing task" }),
  ).toBeChecked();

  const mockEditor = {
    draft: {
      section: {
        projects: [
          {
            projectId: PROJECT_ID,
            projectName: "Payments",
            ownedStages: [{ stageName: "Development" }],
          },
        ],
        items: [],
      },
    },
    view: {
      viewModel: {
        currentUser: { name: "Test Lead" },
        products: [{ id: PROJECT_ID, name: "Payments" }],
        activityOptions: [],
        ownCurrentWeekItems: [],
        ownNextWeekItems: [],
      },
    },
  } as unknown as Parameters<typeof buildBatchCarryWeekItems>[0];
  const patch = buildBatchCarryWeekItems(mockEditor, [written, skipped], "current");
  expect(patch.addedCount).toBe(1);
  expect(patch.blockedCount).toBe(1);
  expect(patch.carriedStableIds).toEqual([written.stableId]);
  expect(patch.nextItems.map((entry) => entry.stageNames)).toEqual([["Development"]]);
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

  await user.click(
    screen.getByRole("button", { name: "Discussion: Alpha billing task, 1 comments" }),
  );
  const replyBox = await screen.findByLabelText(/Reply to/);
  await user.type(replyBox, "Will share details shortly");
  await user.click(screen.getByRole("button", { name: "Close comments" }));

  await user.click(screen.getByTestId("overview-undo-btn"));

  expect(
    screen.getByRole("button", { name: "Edit text: Alpha billing task, This week" }),
  ).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Edit text: Beta retry policy, This week" }),
  ).toBeVisible();
  expect(screen.getByTestId("overview-undo-btn")).toBeVisible();

  await user.click(
    screen.getByRole("button", { name: "Discussion: Alpha billing task, 1 comments" }),
  );
  await user.clear(await screen.findByLabelText(/Reply to/));
  await user.click(screen.getByRole("button", { name: "Close comments" }));

  await user.click(screen.getByTestId("overview-undo-btn"));
  await waitFor(() =>
    expect(
      screen.queryByRole("button", { name: "Edit text: Alpha billing task, This week" }),
    ).toBeNull(),
  );
  expect(
    screen.queryByRole("button", { name: "Edit text: Beta retry policy, This week" }),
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
  await user.click(screen.getByRole("button", { name: /1\. Carry from last week/ }));

  const carryStep = await screen.findByTestId("guided-carry-step");
  const summary = await within(carryStep).findByTestId(
    "guided-carried-summary",
    {},
    { timeout: 1500 },
  );
  expect(within(summary).getByText("Current work")).toBeVisible();
  expect(within(summary).getByText("In This week")).toBeVisible();
});

function ReportSwitchHarness({ secondReportId }: { readonly secondReportId: string }) {
  const [reportId, setReportId] = useState(REPORT_ID);
  const trpc = useTRPC();
  const editor = useLeadFormEditor({ reportId, mode: "overview" });
  const overviewQ = useQuery({
    ...trpc.leadForm.statusOverview.queryOptions({ reportId }),
    placeholderData: (previous) => previous,
  });
  if (!overviewQ.data) return null;
  return (
    <>
      <button type="button" onClick={() => setReportId(secondReportId)}>
        Switch report
      </button>
      <LeadStatusOverviewContent
        targetReportId={reportId}
        output={overviewQ.data}
        editor={editor}
        refreshError={false}
        onRefresh={() => undefined}
      />
    </>
  );
}

it("resets keptNextIds when switching reports without unmounting the overview controller", async () => {
  const user = userEvent.setup();
  const secondReportId = "a0000000-0000-4000-8000-000000000401";
  const sharedPriorPlan: ReportSectionReadModel["items"][number] = {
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

  render(
    <Wrapper predecessorItem={sharedPriorPlan}>
      <ReportSwitchHarness secondReportId={secondReportId} />
    </Wrapper>,
  );

  const carryStep = await screen.findByTestId("guided-carry-step");
  const candidateList = within(carryStep).getByRole("list", {
    name: "Unfinished items from last week",
  });
  expect(within(candidateList).getByText("Next work")).toBeVisible();

  await user.click(within(candidateList).getByRole("button", { name: "Next week" }));
  await waitFor(() =>
    expect(within(carryStep).getByText(/No unfinished items remain from last week/)).toBeVisible(),
  );

  await user.click(screen.getByRole("button", { name: "Switch report" }));

  const reloadedList = await waitFor(async () => {
    const step = await screen.findByTestId("guided-carry-step");
    return within(step).getByRole("list", { name: "Unfinished items from last week" });
  });
  expect(within(reloadedList).getByText("Next work")).toBeVisible();
  expect(within(reloadedList).getByRole("button", { name: "Next week" })).toBeVisible();
});

function CarrySwitchHarness({ secondReportId }: { readonly secondReportId: string }) {
  const [reportId, setReportId] = useState(REPORT_ID);
  const trpc = useTRPC();
  const editor = useLeadFormEditor({ reportId: REPORT_ID, mode: "overview" });
  const overviewQ = useQuery({
    ...trpc.leadForm.statusOverview.queryOptions({ reportId }),
    placeholderData: (previous) => previous,
  });
  if (!overviewQ.data) return null;
  return (
    <>
      <button type="button" onClick={() => setReportId(secondReportId)}>
        Switch report
      </button>
      <LeadStatusOverviewContent
        targetReportId={reportId}
        output={{ ...overviewQ.data, current: { ...overviewQ.data.current, reportId } }}
        editor={editor}
        refreshError={false}
        onRefresh={() => undefined}
      />
    </>
  );
}

it("resets carry step selection and confirmation when switching reports on the same mounted shell", async () => {
  const user = userEvent.setup();
  const secondReportId = "a0000000-0000-4000-8000-000000000501";
  const sharedPriorItem: ReportSectionReadModel["items"][number] = {
    id: "a0000000-0000-4000-8000-000000000571",
    stableId: "a0000000-0000-4000-8000-000000000572",
    projectId: PROJECT_ID,
    activityId: null,
    type: "current",
    text: "Finish gateway migration",
    tag: "delivery",
    workflowStatus: "in_progress",
    carriedOver: false,
    stageNames: ["Development"],
  };

  render(
    <Wrapper predecessorItem={sharedPriorItem}>
      <CarrySwitchHarness secondReportId={secondReportId} />
    </Wrapper>,
  );

  const carryStep = await screen.findByTestId("guided-carry-step");
  const checkbox = within(carryStep).getByRole("checkbox", {
    name: "Select to carry: Finish gateway migration",
  });
  await user.click(checkbox);
  expect(checkbox).toBeChecked();
  await user.click(within(carryStep).getByRole("button", { name: "Carry to This week (1)" }));
  expect(within(carryStep).getByRole("button", { name: "Confirm carry" })).toBeVisible();

  await user.click(screen.getByRole("button", { name: "Switch report" }));

  const nextCarryStep = await screen.findByTestId("guided-carry-step");
  expect(
    within(nextCarryStep).getByRole("checkbox", {
      name: "Select to carry: Finish gateway migration",
    }),
  ).not.toBeChecked();
  expect(within(nextCarryStep).queryByRole("button", { name: "Confirm carry" })).toBeNull();
});
