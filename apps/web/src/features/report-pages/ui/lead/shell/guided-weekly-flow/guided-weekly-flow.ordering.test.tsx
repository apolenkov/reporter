import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { LeadOpenWorkHistoryOccurrence, ReportSectionReadModel } from "@weeklyreport/shared";
import { afterEach, expect, it, vi } from "vitest";
import { z } from "zod";

import { projectStatusOverview } from "../../../../../report-sections";
import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import { PROJECT_ID, REPORT_ID, Wrapper } from "../tests/lead-status-overview.fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => {
  vi.restoreAllMocks();
});

function serverSortedSaveDraft(onSaved?: (section: ReportSectionReadModel) => void) {
  return (input: unknown, current: ReportSectionReadModel) => {
    const body = input as { version: number; items: ReportSectionReadModel["items"] };
    const items = body.items
      .map((item) => ({
        ...item,
        id: crypto.randomUUID(),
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
  };
}

function visibleOrderOf(texts: readonly string[], container: HTMLElement): string[] {
  const html = container.innerHTML;
  return [...texts].toSorted((a, b) => html.indexOf(a) - html.indexOf(b));
}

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
  await user.click(screen.getByRole("button", { name: "Continue to Step 3: Preview & submit" }));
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
    type: "next",
    text: "First carried plan",
    tag: "delivery",
    workflowStatus: "planned",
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
        workflowStatus: "paused",
        carriedOver: false,
        pausedReason: "Waiting on partner",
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
  await user.click(within(carryStep).getByRole("button", { name: "Select all (3)" }));
  await user.click(within(carryStep).getByRole("button", { name: "Carry to This week (3)" }));
  await user.click(within(carryStep).getByRole("button", { name: "Confirm carry" }));
  await waitFor(() =>
    expect(within(carryStep).getByTestId("guided-carried-summary")).toBeVisible(),
  );

  const expected = ["First carried plan", "Second carried open item", "Third carried paused item"];
  const savedCarried = ((savedSection as ReportSectionReadModel | null)?.items ?? []).filter((i) =>
    expected.includes(i.text),
  );
  expect(savedCarried.map((i) => i.stableId)).toEqual([
    priorItem.stableId,
    ...openWork.map((entry) => entry.item.stableId),
  ]);

  await user.click(screen.getByRole("button", { name: "Continue to Step 2: Write & plan" }));
  expect(await screen.findByText("Third carried paused item")).toBeVisible();
  expect(visibleOrderOf(expected, container)).toEqual(expected);

  await user.click(screen.getByRole("button", { name: "Continue to Step 3: Preview & submit" }));
  const preview = await screen.findByTestId("guided-preview-step");
  expect(visibleOrderOf(expected, preview)).toEqual(expected);
});
