import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { afterEach, expect, it, vi } from "vitest";

import { groupItemsByProject } from "../../../../../report-sections/model/weekly-report-groupers/weekly-report-groupers";
import { AccordionSections } from "../../../product/accordion-sections";
import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import {
  openMoveMenu,
  PROJECT_ID,
  REPORT_ID,
  Wrapper,
} from "../tests/lead-status-overview.fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => {
  vi.restoreAllMocks();
});

function serverSortedSaveDraft(onSaved?: (section: ReportSectionReadModel) => void) {
  return vi.fn((input: unknown, current: ReportSectionReadModel) => {
    const body = input as { version: number; items: ReportSectionReadModel["items"] };
    const items = body.items
      .map((item) => ({
        ...item,
        id: item.id ?? crypto.randomUUID(),
        stableId: item.stableId ?? crypto.randomUUID(),
      }))
      .toSorted((left, right) => {
        if (left.stableId < right.stableId) return -1;
        return left.stableId > right.stableId ? 1 : 0;
      });
    const next: ReportSectionReadModel = {
      ...current,
      version: body.version + 1,
      items,
    };
    onSaved?.(next);
    return Promise.resolve({
      ...next,
      foreignItems: [],
      foreignRisks: [],
      foreignDecisions: [],
    });
  });
}

function laneRowTexts(root: HTMLElement, source: "previous" | "current" | "next"): string[] {
  const lane = [...root.querySelectorAll<HTMLElement>("[data-overview-lineage-lane]")].find(
    (candidate) => candidate.dataset.overviewLineageLane === source,
  );
  if (!lane) throw new Error(`Expected ${source} lane`);
  return [...lane.querySelectorAll("[data-testid=overview-lineage-row]")].map(
    (li) => li.textContent,
  );
}

function renderHeadOrder(section: ReportSectionReadModel): {
  readonly current: string[];
  readonly next: string[];
  readonly markers: (string | undefined)[];
} {
  const weeks = groupItemsByProject([section]).get(PROJECT_ID);
  if (!weeks) throw new Error("Expected grouped project items");
  const { container } = render(
    <AccordionSections
      report={{
        id: PROJECT_ID,
        authorIds: [section.authorId],
        initials: "PA",
        name: "Payments",
        status: "on-track",
        statusLabel: "On track",
        leads: "Test Lead",
        risks: [],
        decisions: [],
        priorities: [],
        currentWeek: weeks.current,
        nextWeek: weeks.next,
      }}
      review={undefined}
      showNeedsAttention={false}
    />,
  );
  const rows = [...container.querySelectorAll('[data-accordion-row="item"]')];
  const sectionTitles = rows.map((row) => row.querySelector("p")?.textContent ?? "");
  return {
    current: sectionTitles.slice(0, weeks.current.length),
    next: sectionTitles.slice(weeks.current.length),
    markers: rows.map((row) => row.firstElementChild?.textContent),
  };
}

it("matches Head priority order and numbering across Last, This, and Next week on Step 2, after save, and on Step 3", async () => {
  const user = userEvent.setup();
  const rankedCurrent: ReportSectionReadModel["items"][number] = {
    id: "a0000000-0000-4000-8000-000000000014",
    stableId: "a0000000-0000-4000-8000-000000000015",
    projectId: PROJECT_ID,
    activityId: null,
    type: "current",
    text: "Second current work",
    priorityRank: 2,
    tag: "delivery",
    workflowStatus: "in_progress",
    pausedReason: null,
    carriedOver: false,
    nextStepText: null,
    stageNames: ["Development"],
  };
  const rankedNext: ReportSectionReadModel["items"][number] = {
    id: "a0000000-0000-4000-8000-000000000024",
    stableId: "a0000000-0000-4000-8000-000000000025",
    projectId: PROJECT_ID,
    activityId: null,
    type: "next",
    text: "Second next work",
    priorityRank: 2,
    tag: "delivery",
    workflowStatus: "planned",
    pausedReason: null,
    carriedOver: false,
    nextStepText: null,
    stageNames: ["Development"],
  };
  const predecessorItems: readonly ReportSectionReadModel["items"][number][] = [
    {
      id: "a0000000-0000-4000-8000-000000000031",
      stableId: "a0000000-0000-4000-8000-000000000032",
      projectId: PROJECT_ID,
      activityId: null,
      type: "current",
      text: "First last-week update",
      priorityRank: null,
      tag: "delivery",
      workflowStatus: "done",
      pausedReason: null,
      carriedOver: false,
      stageNames: ["Development"],
    },
    {
      id: "a0000000-0000-4000-8000-000000000033",
      stableId: "a0000000-0000-4000-8000-000000000034",
      projectId: PROJECT_ID,
      activityId: null,
      type: "current",
      text: "Ranked last-week update",
      priorityRank: 1,
      tag: "delivery",
      workflowStatus: "done",
      pausedReason: null,
      carriedOver: false,
      stageNames: ["Development"],
    },
  ];

  const saved: { current: ReportSectionReadModel | null } = { current: null };
  const saveDraft = serverSortedSaveDraft((next) => {
    saved.current = next;
  });

  const { container } = render(
    <Wrapper
      additionalItems={[rankedCurrent, rankedNext]}
      predecessorItems={predecessorItems}
      saveDraft={saveDraft}
    >
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );

  // Step 2: prioritized rows come first (1.) despite larger stableIds.
  await screen.findByText("Second current work");
  const step2Payments = within(container).getByRole("article", { name: "Product Payments" });
  expect(laneRowTexts(step2Payments, "current")[0]).toContain("1.");
  expect(laneRowTexts(step2Payments, "current")[0]).toContain("Second current work");
  expect(laneRowTexts(step2Payments, "current")[0]).toContain("Priority 2");
  expect(laneRowTexts(step2Payments, "current")[1]).toContain("2.");
  expect(laneRowTexts(step2Payments, "current")[1]).toContain("Current work");
  expect(laneRowTexts(step2Payments, "next")[0]).toContain("1.");
  expect(laneRowTexts(step2Payments, "next")[0]).toContain("Second next work");
  expect(laneRowTexts(step2Payments, "next")[0]).toContain("Priority 2");
  expect(laneRowTexts(step2Payments, "next")[1]).toContain("2.");
  expect(laneRowTexts(step2Payments, "next")[1]).toContain("Next work");

  // Trigger a server-sorted save (stableId ascending on the server) and verify Step 2 order holds.
  await user.click(screen.getByRole("button", { name: "Edit text: Current work, This week" }));
  const inlineEditor = await screen.findByRole("textbox", { name: "Edit item text" });
  await user.type(inlineEditor, " updated{Enter}");
  await waitFor(() => expect(saveDraft).toHaveBeenCalledOnce());
  expect(laneRowTexts(step2Payments, "current")[0]).toContain("Second current work");
  expect(laneRowTexts(step2Payments, "current")[1]).toContain("Current work updated");

  // Step 3 preview: Last week, This week, and Next week match Head view order and numbering.
  await user.click(screen.getByRole("button", { name: "Continue to Step 3: Preview & submit" }));
  const preview = await screen.findByTestId("guided-preview-step");
  const previewPayments = within(preview).getByRole("article", { name: "Product Payments" });

  expect(laneRowTexts(previewPayments, "previous")[0]).toContain("1.");
  expect(laneRowTexts(previewPayments, "previous")[0]).toContain("Ranked last-week update");
  expect(laneRowTexts(previewPayments, "previous")[1]).toContain("2.");
  expect(laneRowTexts(previewPayments, "previous")[1]).toContain("First last-week update");

  if (!saved.current) throw new Error("Expected saved section");
  const head = renderHeadOrder(saved.current);
  expect(head.current).toEqual(["Second current work", "Current work updated"]);
  expect(head.next).toEqual(["Second next work", "Next work"]);
  expect(head.markers).toEqual(["1.", "2.", "1.", "2."]);

  expect(laneRowTexts(previewPayments, "current")[0]).toContain("Priority 2");
  expect(laneRowTexts(previewPayments, "next")[0]).toContain("Priority 2");

  const previewCurrentOrder =
    previewPayments.textContent.match(/Second current work|Current work updated/g) ?? [];
  const previewNextOrder = previewPayments.textContent.match(/Second next work|Next work/g) ?? [];
  expect(previewCurrentOrder).toEqual(head.current);
  expect(previewNextOrder).toEqual(head.next);
});

it("preserves priorityRank order after Step 1 carry and after moving an item between weeks", async () => {
  const user = userEvent.setup();
  const predecessorItems: readonly ReportSectionReadModel["items"][number][] = [
    {
      id: "a0000000-0000-4000-8000-000000000071",
      stableId: "a0000000-0000-4000-8000-000000000072",
      projectId: PROJECT_ID,
      activityId: null,
      type: "next",
      text: "Unranked carried plan",
      priorityRank: null,
      tag: "delivery",
      workflowStatus: "planned",
      carriedOver: false,
      stageNames: ["Development"],
    },
    {
      id: "a0000000-0000-4000-8000-000000000081",
      stableId: "a0000000-0000-4000-8000-000000000082",
      projectId: PROJECT_ID,
      activityId: null,
      type: "next",
      text: "Top-priority carried plan",
      priorityRank: 1,
      tag: "delivery",
      workflowStatus: "planned",
      carriedOver: false,
      stageNames: ["Development"],
    },
  ];

  const saved: { current: ReportSectionReadModel | null } = { current: null };
  const saveDraft = serverSortedSaveDraft((next) => {
    saved.current = next;
  });

  const { container } = render(
    <Wrapper predecessorItems={predecessorItems} saveDraft={saveDraft}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );

  // Carry both plans into This week on Step 1.
  const carryStep = await screen.findByTestId("guided-carry-step");
  await user.click(within(carryStep).getByRole("button", { name: "Select all (2)" }));
  await user.click(within(carryStep).getByRole("button", { name: "Carry to This week (2)" }));
  await user.click(within(carryStep).getByRole("button", { name: "Confirm carry" }));
  await waitFor(() =>
    expect(within(carryStep).getByTestId("guided-carried-summary")).toBeVisible(),
  );

  // Step 2: Top-priority carried plan floats to 1. ahead of Current work and Unranked carried plan.
  await user.click(screen.getByRole("button", { name: "Continue to Step 2: Write & plan" }));
  await screen.findByText("Top-priority carried plan");
  const step2Payments = within(container).getByRole("article", { name: "Product Payments" });
  expect(laneRowTexts(step2Payments, "current")[0]).toContain("1.");
  expect(laneRowTexts(step2Payments, "current")[0]).toContain("Top-priority carried plan");
  expect(laneRowTexts(step2Payments, "current")[1]).toContain("2.");
  expect(laneRowTexts(step2Payments, "current")[1]).toContain("Current work");
  expect(laneRowTexts(step2Payments, "current")[2]).toContain("3.");
  expect(laneRowTexts(step2Payments, "current")[2]).toContain("Unranked carried plan");

  // Move Top-priority carried plan to Next week and verify it floats to 1. in Next week too.
  saveDraft.mockClear();
  await user.click(await openMoveMenu("Top-priority carried plan", "next week"));
  await waitFor(() => expect(saveDraft).toHaveBeenCalledOnce());
  expect(laneRowTexts(step2Payments, "next")[0]).toContain("1.");
  expect(laneRowTexts(step2Payments, "next")[0]).toContain("Top-priority carried plan");
  expect(laneRowTexts(step2Payments, "next")[1]).toContain("2.");
  expect(laneRowTexts(step2Payments, "next")[1]).toContain("Next work");

  // Step 3 preview and Head view agree after carry + week move + save.
  await user.click(screen.getByRole("button", { name: "Continue to Step 3: Preview & submit" }));
  const preview = await screen.findByTestId("guided-preview-step");
  const previewPayments = within(preview).getByRole("article", { name: "Product Payments" });
  if (!saved.current) throw new Error("Expected saved section");
  const head = renderHeadOrder(saved.current);
  expect(head.current).toEqual(["Current work", "Unranked carried plan"]);
  expect(head.next).toEqual(["Top-priority carried plan", "Next work"]);
  expect(laneRowTexts(previewPayments, "next")[0]).toContain("Top-priority carried plan");
  expect(laneRowTexts(previewPayments, "next")[1]).toContain("Next work");
});
