import { fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { LeadOpenWorkHistoryOccurrence, ReportSectionReadModel } from "@weeklyreport/shared";
import { afterEach, expect, it, vi } from "vitest";
import { z } from "zod";

import { makeReportSectionFixture } from "../../../../../../test-utils/report-section-fixtures";
import { projectStatusOverview } from "../../../../../report-sections";
import { WON_T_DO_RESOLUTION } from "../../../../../report-sections/model/status-overview-next-step/status-overview.fixtures";
import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import { CARRY_ITEM, carryRow, serverSortedSaveDraft } from "../tests/guided-carry.fixtures";
import { PROJECT_ID, REPORT_ID, Wrapper } from "../tests/lead-status-overview.fixtures";
import { useGuidedWeeklyFlow } from "./use-guided-weekly-flow";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => {
  vi.restoreAllMocks();
});

function visibleOrderOf(texts: readonly string[], container: HTMLElement): string[] {
  const html = container.innerHTML;
  return [...texts].toSorted((a, b) => html.indexOf(a) - html.indexOf(b));
}

const CARRY_SECOND: ReportSectionReadModel["items"][number] = {
  ...CARRY_ITEM,
  id: "a0000000-0000-4000-8000-000000000073",
  stableId: "a0000000-0000-4000-8000-000000000074",
  text: "Review gateway telemetry",
};

it("preserves exact paste order for three lines on Step 2, Step 3 preview, and after reopening", async () => {
  const descendingUuids = [
    "f0000000-0000-4000-8000-000000000009",
    "e0000000-0000-4000-8000-000000000008",
    "d0000000-0000-4000-8000-000000000007",
    "c0000000-0000-4000-8000-000000000006",
    "b0000000-0000-4000-8000-000000000005",
    "90000000-0000-4000-8000-000000000004",
    "80000000-0000-4000-8000-000000000003",
    "70000000-0000-4000-8000-000000000002",
    "60000000-0000-4000-8000-000000000001",
  ] as const;
  let uuidIndex = 0;
  vi.spyOn(crypto, "randomUUID").mockImplementation(
    () =>
      descendingUuids[uuidIndex++ % descendingUuids.length] ??
      "50000000-0000-4000-8000-000000000000",
  );

  const user = userEvent.setup();
  let lastSavedSection: ReportSectionReadModel | null = null;
  const { container, unmount } = render(
    <Wrapper
      saveDraft={serverSortedSaveDraft((saved) => {
        lastSavedSection = saved;
      })}
    >
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );

  const input = await screen.findByRole("textbox", {
    name: "Add what happened — Payments, This week",
  });
  fireEvent.paste(input, {
    clipboardData: {
      getData: () => "Alpha billing task\nBeta retry policy\nGamma metrics dashboard",
    },
  });

  const expected = ["Alpha billing task", "Beta retry policy", "Gamma metrics dashboard"];
  expect(await screen.findByText("Alpha billing task")).toBeVisible();
  expect(screen.getByText("Beta retry policy")).toBeVisible();
  expect(screen.getByText("Gamma metrics dashboard")).toBeVisible();

  // Step 2: items must appear in exact paste order.
  expect(visibleOrderOf(expected, container)).toEqual(expected);

  // Saved server payload must also hold valid ascending UUID stableIds in paste order.
  const savedItems = (lastSavedSection as ReportSectionReadModel | null)?.items ?? [];
  const pastedSaved = savedItems.filter((item) => expected.includes(item.text));
  expect(pastedSaved.map((item) => item.text)).toEqual(expected);
  for (const item of pastedSaved) {
    expect(z.uuid().safeParse(item.stableId).success).toBe(true);
  }

  // Step 3 preview: items must keep exact paste order.
  await user.click(screen.getByRole("button", { name: "Review" }));
  const preview = await screen.findByTestId("guided-preview-step");
  expect(visibleOrderOf(expected, preview)).toEqual(expected);

  // Reopen simulation: projecting the server-sorted saved section on fresh load keeps exact paste order.
  unmount();
  const persistedSection = lastSavedSection as ReportSectionReadModel | null;
  if (!persistedSection) throw new Error("Expected saved section");
  const reopenedOverview = projectStatusOverview(
    {
      current: {
        reportId: REPORT_ID,
        periodStart: new Date("2026-08-31T00:00:00.000Z"),
        periodEnd: new Date("2026-09-06T00:00:00.000Z"),
        section: persistedSection,
      },
      predecessor: { availability: "unavailable", reason: "no_predecessor" },
    },
    { currentItemsEditable: true },
  );
  const reopenedTexts = (
    reopenedOverview.units.find((unit) => unit.id === PROJECT_ID)?.columns.currentWeek.items ?? []
  )
    .map((item) => item.text)
    .filter((text) => expected.includes(text));
  expect(reopenedTexts).toEqual(expected);
});

it("keeps carried items from Step 1 in deterministic durable identity order across Step 2 and Step 3", async () => {
  const user = userEvent.setup();
  const priorItem: ReportSectionReadModel["items"][number] = {
    id: "a0000000-0000-4000-8000-000000000071",
    stableId: "a0000000-0000-4000-8000-000000000072",
    projectId: PROJECT_ID,
    activityId: null,
    type: "current",
    text: "First carried plan",
    tag: "delivery",
    workflowStatus: "in_progress",
    carriedOver: false,
    stageNames: ["Development"],
  };
  const openWork: readonly LeadOpenWorkHistoryOccurrence[] = [
    {
      source: "published",
      reportId: "a0000000-0000-4000-8000-000000000083",
      reportSectionId: "a0000000-0000-4000-8000-000000000084",
      periodStart: new Date("2026-08-17T00:00:00.000Z"),
      periodEnd: new Date("2026-08-23T00:00:00.000Z"),
      parent: { kind: "product", id: PROJECT_ID, name: "Payments" },
      item: {
        id: "a0000000-0000-4000-8000-000000000081",
        stableId: "a0000000-0000-4000-8000-000000000082",
        projectId: PROJECT_ID,
        activityId: null,
        type: "next",
        text: "Second carried open item",
        tag: "delivery",
        workflowStatus: "postponed",
        carriedOver: false,
        pausedReason: null,
        stageNames: ["Development"],
      },
    },
    {
      source: "published",
      reportId: "a0000000-0000-4000-8000-000000000093",
      reportSectionId: "a0000000-0000-4000-8000-000000000094",
      periodStart: new Date("2026-08-10T00:00:00.000Z"),
      periodEnd: new Date("2026-08-16T00:00:00.000Z"),
      parent: { kind: "product", id: PROJECT_ID, name: "Payments" },
      item: {
        id: "a0000000-0000-4000-8000-000000000091",
        stableId: "a0000000-0000-4000-8000-000000000092",
        projectId: PROJECT_ID,
        activityId: null,
        type: "current",
        text: "Third carried paused item",
        tag: "delivery",
        workflowStatus: "in_progress",
        carriedOver: false,
        pausedReason: null,
        stageNames: ["Development"],
      },
    },
  ];

  let savedSection: ReportSectionReadModel | null = null;
  const { container } = render(
    <Wrapper
      predecessorItem={priorItem}
      openWork={openWork}
      saveDraft={serverSortedSaveDraft((saved) => {
        savedSection = saved;
      })}
    >
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );

  const carryStep = await screen.findByTestId("guided-carry-step");
  expect(await within(carryStep).findByText("Third carried paused item")).toBeVisible();
  await user.click(within(carryStep).getByRole("checkbox", { name: "Select all" }));
  await user.click(
    within(
      within(carryStep).getByRole("group", { name: "One decision for the marked rows" }),
    ).getByRole("button", { name: "This week" }),
  );
  await user.click(within(carryStep).getByRole("button", { name: "Apply" }));
  await waitFor(() => {
    expect(within(carryStep).getByTestId("guided-carried-summary")).toBeVisible();
  });

  const expected = ["First carried plan", "Second carried open item", "Third carried paused item"];
  const savedCarried = ((savedSection as ReportSectionReadModel | null)?.items ?? []).filter((i) =>
    expected.includes(i.text),
  );
  expect(savedCarried.map((i) => i.stableId)).toEqual([
    priorItem.stableId,
    ...openWork.map((entry) => entry.item.stableId),
  ]);

  await user.click(screen.getByRole("button", { name: "Continue to this and next week" }));
  expect(await screen.findByText("Third carried paused item")).toBeVisible();
  expect(visibleOrderOf(expected, container)).toEqual(expected);

  await user.click(screen.getByRole("button", { name: "Review" }));
  const preview = await screen.findByTestId("guided-preview-step");
  expect(visibleOrderOf(expected, preview)).toEqual(expected);
});

it("does not offer a predecessor whose stableId is already resolved in this week's section", async () => {
  const resolved: ReportSectionReadModel["items"][number] = {
    id: "a0000000-0000-4000-8000-000000000075",
    stableId: CARRY_ITEM.stableId,
    projectId: PROJECT_ID,
    activityId: null,
    type: "current",
    text: CARRY_ITEM.text,
    tag: "delivery",
    workflowStatus: "in_progress",
    carriedOver: false,
    stageNames: ["Development"],
    resolution: WON_T_DO_RESOLUTION,
  };
  const user = userEvent.setup();
  render(
    <Wrapper predecessorItem={CARRY_ITEM} additionalItems={[resolved]}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await screen.findByRole("navigation", { name: "Weekly report steps" });
  await user.click(screen.getByRole("button", { name: /^Last week/ }));
  const carryStep = await screen.findByTestId("guided-carry-step");
  expect(within(carryStep).queryByText(CARRY_ITEM.text)).toBeNull();
  expect(within(carryStep).queryByRole("button", { name: "Apply" })).toBeNull();
});

it("marks and clears a paused row with Select all and keeps its paused status and reason", async () => {
  const user = userEvent.setup();
  const saved: { current: ReportSectionReadModel | null } = { current: null };
  const paused: ReportSectionReadModel["items"][number] = {
    ...CARRY_ITEM,
    id: "a0000000-0000-4000-8000-000000000077",
    stableId: "a0000000-0000-4000-8000-000000000078",
    text: "Waiting migration",
    workflowStatus: "paused",
    pausedReason: "Waiting on vendor",
  };
  render(
    <Wrapper
      predecessorItems={[paused, CARRY_SECOND]}
      saveDraft={serverSortedSaveDraft((next) => {
        saved.current = next;
      })}
    >
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const carryStep = await screen.findByTestId("guided-carry-step");
  const pausedRow = carryRow(carryStep, "Waiting migration");
  const pausedGroup = within(pausedRow).getByRole("group", {
    name: "Destination: Waiting migration",
  });
  await user.click(within(carryStep).getByRole("checkbox", { name: "Select all" }));
  const box = within(pausedRow).getByRole("checkbox", { name: "Mark: Waiting migration" });
  expect(box).toBeChecked();
  expect(within(carryStep).getByTestId("guided-marked-count")).toHaveTextContent("2 marked");
  await user.click(within(carryStep).getByRole("checkbox", { name: "Select all" }));
  expect(box).not.toBeChecked();
  await user.click(within(carryStep).getByRole("checkbox", { name: "Select all" }));
  await user.click(box);
  expect(within(carryStep).getByTestId("guided-marked-count")).toHaveTextContent("1 marked");
  await user.click(
    within(
      within(carryStep).getByRole("group", { name: "One decision for the marked rows" }),
    ).getByRole("button", { name: "This week" }),
  );
  expect(within(pausedGroup).getByRole("button", { name: "This week" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  expect(within(carryStep).getByTestId("guided-carry-tally")).toHaveTextContent(
    "This week 1 · Next 0 · Pause 0",
  );
  await user.click(within(pausedGroup).getByRole("button", { name: "This week" }));
  await user.click(within(carryStep).getByRole("button", { name: "Apply" }));
  await waitFor(() => {
    expect(saved.current?.items.find((item) => item.stableId === paused.stableId)).toMatchObject({
      type: "current",
      workflowStatus: "paused",
      pausedReason: "Waiting on vendor",
    });
  });
});

it("applies the shared decision only to the marked rows, keeping other choices", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper predecessorItems={[CARRY_ITEM, CARRY_SECOND]}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const carryStep = await screen.findByTestId("guided-carry-step");
  const firstRow = carryRow(carryStep, CARRY_ITEM.text);
  const firstGroup = within(firstRow).getByRole("group", {
    name: `Destination: ${CARRY_ITEM.text}`,
  });
  await user.click(within(firstGroup).getByRole("button", { name: "Next week" }));
  await user.click(
    within(carryRow(carryStep, CARRY_SECOND.text)).getByRole("checkbox", {
      name: `Mark: ${CARRY_SECOND.text}`,
    }),
  );
  await user.click(
    within(
      within(carryStep).getByRole("group", { name: "One decision for the marked rows" }),
    ).getByRole("button", { name: "This week" }),
  );
  expect(within(firstGroup).getByRole("button", { name: "Next week" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(within(firstGroup).getByRole("button", { name: "This week" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  expect(within(carryStep).getByTestId("guided-carry-tally")).toHaveTextContent(
    "This week 1 · Next 1 · Pause 0",
  );
});

it("validates a pause reason at the field for length and invisible text", async () => {
  const user = userEvent.setup();
  const saved: { current: ReportSectionReadModel | null } = { current: null };
  render(
    <Wrapper
      predecessorItem={CARRY_ITEM}
      saveDraft={serverSortedSaveDraft((next) => {
        saved.current = next;
      })}
    >
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const carryStep = await screen.findByTestId("guided-carry-step");
  const group = within(carryRow(carryStep, CARRY_ITEM.text)).getByRole("group", {
    name: `Destination: ${CARRY_ITEM.text}`,
  });
  await user.click(within(group).getByRole("button", { name: "Pause" }));
  const field = within(carryStep).getByRole("textbox", {
    name: `Pause reason: ${CARRY_ITEM.text}`,
  });
  fireEvent.change(field, { target: { value: "A".repeat(501) } });
  expect(within(carryStep).getByRole("alert")).toHaveTextContent(
    "Pause reason must be 500 characters or fewer.",
  );
  fireEvent.change(field, { target: { value: "\u200B" } });
  expect(within(carryStep).getByRole("alert")).toHaveTextContent(
    "Text must contain visible characters",
  );
  await user.click(within(carryStep).getByRole("button", { name: "Apply" }));
  expect(saved.current).toBeNull();
  expect(field).toHaveAttribute("aria-invalid", "true");
});

const lastPlan: ReportSectionReadModel["items"][number] = {
  ...CARRY_ITEM,
  type: "next",
  workflowStatus: "planned",
};
function overviewWithPlans(items: readonly ReportSectionReadModel["items"][number][]) {
  const projects = [
    {
      projectId: PROJECT_ID,
      projectName: "Payments",
      trafficLight: "green" as const,
      ownedStages: [
        {
          stageId: "a0000000-0000-4000-8000-000000000003",
          stageName: "Development",
          sortOrder: 0,
          status: "green" as const,
        },
      ],
    },
  ];
  const predecessorId = "a0000000-0000-4000-8000-000000000008";
  return projectStatusOverview(
    {
      current: {
        reportId: REPORT_ID,
        periodStart: new Date("2026-08-31T00:00:00.000Z"),
        periodEnd: new Date("2026-09-06T00:00:00.000Z"),
        section: makeReportSectionFixture({ reportId: REPORT_ID, projects }),
      },
      predecessor: {
        availability: "available",
        source: "submitted",
        reportId: predecessorId,
        periodStart: new Date("2026-08-24T00:00:00.000Z"),
        periodEnd: new Date("2026-08-30T00:00:00.000Z"),
        section: {
          ...makeReportSectionFixture({ reportId: predecessorId, projects, items: [...items] }),
          status: "submitted" as const,
        },
      },
    },
    { currentItemsEditable: true },
  );
}
const currentStep = () =>
  within(screen.getByRole("navigation", { name: "Weekly report steps" }))
    .getAllByRole("button")
    .filter((step) => step.getAttribute("aria-current") === "step")
    .map((step) => step.dataset.guidedStep);

it("stays on Step 1 after the answer to the last plan of the previous week", async () => {
  const user = userEvent.setup();
  // Mock mirrors the real call signature; the unused parameter keeps the rest in position.
  const resolvePlan = vi.fn((_input: unknown, section: ReportSectionReadModel) =>
    Promise.resolve({
      stableId: CARRY_ITEM.stableId,
      section: {
        ...section,
        version: section.version + 1,
        items: [
          ...section.items,
          { ...CARRY_ITEM, id: "a0000000-0000-4000-8000-000000000076", carriedOver: true },
        ],
      },
    }),
  );
  render(
    <Wrapper predecessorItem={lastPlan} resolvePlan={resolvePlan}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );

  const question = { name: `How did it go? ${CARRY_ITEM.text}` };
  const choices = await screen.findByRole("group", question);
  await user.click(within(choices).getByRole("button", { name: "In progress" }));

  await waitFor(() => {
    expect(screen.queryByRole("group", question)).toBeNull();
  });
  expect(currentStep()).toEqual(["carry"]);
});

it("stays on Step 2 when a refresh brings a plan that still needs an answer", () => {
  const editable = {
    draft: { section: makeReportSectionFixture({ reportId: REPORT_ID }) },
    view: { viewModel: { isReadOnly: false } },
  } as unknown as Parameters<typeof useGuidedWeeklyFlow>[0]["editor"];
  const noPlans: readonly ReportSectionReadModel["items"][number][] = [];
  const { result, rerender } = renderHook(
    ({ plans }) =>
      useGuidedWeeklyFlow({
        reportId: REPORT_ID,
        editor: editable,
        model: overviewWithPlans(plans),
        openWorkItems: [],
        pendingInput: false,
        writeFormOpen: false,
        writeWithUndo: () => Promise.resolve(true),
        commitBatch: () => Promise.resolve(true),
      }),
    { initialProps: { plans: noPlans } },
  );
  expect(result.current.step).toBe("write");

  rerender({ plans: [lastPlan] });
  expect(result.current.pendingCarryCount).toBe(1);
  expect(result.current.step).toBe("write");
});
