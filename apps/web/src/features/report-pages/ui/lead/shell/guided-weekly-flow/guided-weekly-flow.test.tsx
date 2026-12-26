import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";

import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import {
  expectReadOnlyReasonWithoutVisibleDuplicate,
  PROJECT_ID,
  REPORT_ID,
  Wrapper,
} from "../tests/lead-status-overview.fixtures";

const previewParams = vi.hoisted(() => new URLSearchParams());

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => previewParams,
}));

afterEach(() => {
  previewParams.delete("step");
  vi.unstubAllGlobals();
});

const PRIOR_ITEM: ReportSectionReadModel["items"][number] = {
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

const SECOND_PRIOR_ITEM: ReportSectionReadModel["items"][number] = {
  ...PRIOR_ITEM,
  id: "a0000000-0000-4000-8000-000000000073",
  stableId: "a0000000-0000-4000-8000-000000000074",
  text: "Review gateway telemetry",
};

function realisticSaveDraft(
  savedPayloads: unknown[],
  publishedIds: ReadonlySet<string> = new Set(),
) {
  return (input: unknown, current: ReportSectionReadModel) => {
    savedPayloads.push(input);
    const body = input as {
      version: number;
      items: ReportSectionReadModel["items"];
    };
    const present = new Set(body.items.map((item) => item.stableId));
    for (const id of publishedIds) {
      if (!present.has(id)) {
        return Promise.reject(new Error("PUBLISHED_RECORD_LOCKED"));
      }
    }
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

it("defaults to Step 2 without carry items, hides the stepper on submitted reports, and keeps the read-only reason for assistive technology", async () => {
  const { unmount } = render(
    <Wrapper>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const stepper = await screen.findByRole("navigation", { name: "Weekly report steps" });
  expect(stepper).toBeVisible();
  const stepButtons = Array.from(stepper.querySelectorAll<HTMLElement>("[data-guided-step]"));
  expect(stepButtons).toHaveLength(3);
  for (const stepButton of stepButtons) {
    expect(stepButton).toHaveClass("min-h-[var(--touch-target-min)]", "max-w-full");
  }
  expect(screen.getByRole("combobox", { name: /select reporting period/i })).toHaveTextContent(
    /Aug 31/,
  );
  expect(screen.queryByTestId("guided-carry-step")).toBeNull();
  expect(document.querySelector('[data-overview-lineage-lane="previous"]')).toBeNull();
  expect(screen.getAllByText("This week")[0]).toBeVisible();
  expect(screen.getAllByText("Next week")[0]).toBeVisible();
  unmount();

  render(
    <Wrapper submitted predecessorItem={PRIOR_ITEM}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  expect(await screen.findByTestId("lead-report-status-line")).toHaveTextContent("Submitted");
  expectReadOnlyReasonWithoutVisibleDuplicate();
  expect(screen.queryByRole("navigation", { name: "Weekly report steps" })).toBeNull();
});

it("applies per-record destinations in one save with a visible warning and no second confirmation", async () => {
  const user = userEvent.setup();
  const savedPayloads: unknown[] = [];
  render(
    <Wrapper predecessorItem={PRIOR_ITEM} saveDraft={realisticSaveDraft(savedPayloads)}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );

  const carryStep = await screen.findByTestId("guided-carry-step");
  expect(screen.getByText("Finish gateway migration")).toBeVisible();
  expect(within(carryStep).getByText(/Last week's report stays unchanged/i)).toBeVisible();
  expect(screen.getByText(/cannot delete|not deleted/i)).toBeVisible();
  expect(within(carryStep).queryByRole("alert")).toBeNull();
  const row = carryRow(carryStep, "Finish gateway migration");
  const destinationGroup = within(row).getByRole("group", {
    name: "Destination: Finish gateway migration",
  });
  expect(within(destinationGroup).getByRole("button", { name: "This week" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  expect(within(carryStep).getByTestId("guided-carry-tally")).toHaveTextContent(
    "This week 0 · Next 0 · Pause 0",
  );

  await user.click(within(destinationGroup).getByRole("button", { name: "This week" }));
  expect(within(destinationGroup).getByRole("button", { name: "This week" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(within(carryStep).getByTestId("guided-carry-tally")).toHaveTextContent(
    "This week 1 · Next 0 · Pause 0",
  );
  await user.click(within(carryStep).getByRole("button", { name: "Apply" }));

  await waitFor(() => {
    expect(within(carryStep).getByTestId("guided-carried-summary")).toBeVisible();
  });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByTestId("overview-undo-btn")).toBeNull();
  expect(savedPayloads).toHaveLength(1);
  const saved = savedPayloads[0] as {
    items: { id?: string; stableId?: string; text: string; carriedOver?: boolean }[];
  };
  const carried = saved.items.find((entry) => entry.text === "Finish gateway migration");
  expect(carried?.stableId).toBe(PRIOR_ITEM.stableId);
  expect(carried?.carriedOver).toBe(true);
  expect(carried?.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
  expect(within(carryStep).getByTestId("guided-carried-summary")).toHaveTextContent("In This week");
  expect(within(carryStep).getAllByText("Finish gateway migration")).toHaveLength(1);
  expect(within(carryStep).queryByRole("button", { name: "Apply" })).toBeNull();
  expect(savedPayloads).toHaveLength(1);

  await user.click(screen.getByRole("button", { name: "This and next" }));
  expect(await screen.findByText("Finish gateway migration")).toBeVisible();
});

it("requires a reason for Pause and writes the canonical paused tuple", async () => {
  const user = userEvent.setup();
  const savedPayloads: unknown[] = [];
  render(
    <Wrapper
      predecessorItems={[PRIOR_ITEM, SECOND_PRIOR_ITEM]}
      saveDraft={realisticSaveDraft(savedPayloads)}
    >
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );

  const carryStep = await screen.findByTestId("guided-carry-step");
  const pausedRow = carryRow(carryStep, "Finish gateway migration");
  const rowGroup = within(pausedRow).getByRole("group", {
    name: "Destination: Finish gateway migration",
  });
  await user.click(within(rowGroup).getByRole("button", { name: "Pause" }));
  await user.click(within(carryStep).getByRole("button", { name: "Apply" }));
  expect(savedPayloads).toHaveLength(0);

  await user.type(
    within(carryStep).getByRole("textbox", {
      name: "Pause reason: Finish gateway migration",
    }),
    "Waiting on the vendor",
  );
  const secondRow = carryRow(carryStep, "Review gateway telemetry");
  const secondGroup = within(secondRow).getByRole("group", {
    name: "Destination: Review gateway telemetry",
  });
  await user.click(within(secondGroup).getByRole("button", { name: "Next week" }));
  await user.click(within(carryStep).getByRole("button", { name: "Apply" }));

  await waitFor(() => {
    expect(savedPayloads).toHaveLength(1);
  });
  const saved = savedPayloads[0] as {
    items: {
      stableId?: string;
      type: string;
      workflowStatus: string;
      pausedReason?: string | null;
      carriedOver?: boolean;
    }[];
  };
  expect(saved.items.find((entry) => entry.stableId === PRIOR_ITEM.stableId)).toMatchObject({
    type: "current",
    workflowStatus: "paused",
    pausedReason: "Waiting on the vendor",
  });
  expect(saved.items.find((entry) => entry.stableId === SECOND_PRIOR_ITEM.stableId)).toMatchObject({
    type: "next",
    workflowStatus: "planned",
    carriedOver: false,
  });
});

it("keeps pending choices and does not write when switching steps", async () => {
  const user = userEvent.setup();
  const savedPayloads: unknown[] = [];
  render(
    <Wrapper predecessorItem={PRIOR_ITEM} saveDraft={realisticSaveDraft(savedPayloads)}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );

  const carryStep = await screen.findByTestId("guided-carry-step");
  const row = carryRow(carryStep, "Finish gateway migration");
  const group = within(row).getByRole("group", {
    name: "Destination: Finish gateway migration",
  });
  await user.click(within(group).getByRole("button", { name: "Next week" }));
  await user.click(screen.getByRole("button", { name: "This and next" }));
  expect(savedPayloads).toHaveLength(0);
  await user.click(screen.getByRole("button", { name: /^Last week/ }));

  const backStep = await screen.findByTestId("guided-carry-step");
  const backRow = carryRow(backStep, "Finish gateway migration");
  expect(within(backRow).getByRole("button", { name: "Next week" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(within(backStep).getByRole("button", { name: "Apply" })).toHaveFocus();
  expect(savedPayloads).toHaveLength(0);
});

it("gives all marked rows one shared decision", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper predecessorItems={[PRIOR_ITEM, SECOND_PRIOR_ITEM]}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const carryStep = await screen.findByTestId("guided-carry-step");
  const decision = screen.getByRole("group", { name: "One decision for the marked rows" });
  expect(within(decision).getByRole("button", { name: "This week" })).toBeDisabled();
  await user.click(screen.getByRole("checkbox", { name: "Select all" }));
  expect(screen.getByTestId("guided-marked-count")).toHaveTextContent("2 marked");
  await user.click(within(decision).getByRole("button", { name: "This week" }));
  for (const text of ["Finish gateway migration", "Review gateway telemetry"]) {
    const row = carryRow(carryStep, text);
    expect(within(row).getByRole("button", { name: "This week" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  }
  expect(within(carryStep).getByTestId("guided-carry-tally")).toHaveTextContent(
    "This week 2 · Next 0 · Pause 0",
  );
});

it("splits multi-line clipboard paste into separate items and reverts cleanly under server sorting", async () => {
  const user = userEvent.setup();
  const savedPayloads: unknown[] = [];
  render(
    <Wrapper saveDraft={realisticSaveDraft(savedPayloads)}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );

  const input = await screen.findByRole("textbox", {
    name: "Add what happened — Payments, This week",
  });
  fireEvent.paste(input, {
    clipboardData: {
      getData: () => "Alpha billing task\n\nBeta retry policy\nGamma metrics dashboard",
    },
  });

  expect(await screen.findByText("Alpha billing task")).toBeVisible();
  expect(screen.getByText("Beta retry policy")).toBeVisible();
  expect(screen.getByText("Gamma metrics dashboard")).toBeVisible();
  expect(
    await screen.findByText("Pasted 4 lines -> added 3 items. Skipped 1 empty."),
  ).toBeVisible();

  await user.click(screen.getByTestId("overview-undo-btn"));
  await waitFor(() => {
    expect(screen.queryByText("Alpha billing task")).toBeNull();
  });
  expect(screen.queryByText("Beta retry policy")).toBeNull();
  expect(screen.queryByText("Gamma metrics dashboard")).toBeNull();
  expect(screen.queryByText(/Pasted 4 lines/)).toBeNull();
  expect(screen.getByText("Current work")).toBeVisible();
});

it("renders read-only Head preview on Step 3, jumps from readiness links, and opens submit confirmation", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );

  await screen.findByRole("navigation", { name: "Weekly report steps" });
  expect(screen.getByRole("button", { name: "This and next" })).toHaveAccessibleDescription(
    /1 this week · 1 planned/u,
  );
  const continueStep3 = screen.getByRole("button", {
    name: "Review",
  });
  await user.click(continueStep3);
  const preview = await screen.findByTestId("guided-preview-step");
  expect(within(preview).getByText("This is what the head will see")).toBeVisible();
  expect(within(preview).getByText("Current work")).toBeVisible();

  const issueLink = within(preview).getByRole("link", { name: /Analytics/i });
  await user.click(issueLink);
  const analyticsInput = await screen.findByRole("textbox", {
    name: "Add what happened — Analytics, This week",
  });

  fireEvent.paste(analyticsInput, {
    clipboardData: {
      getData: () => "Closed Q3 funnel report\nValidated cohort metrics",
    },
  });
  expect(await screen.findByText("Closed Q3 funnel report")).toBeVisible();

  await user.click(screen.getByRole("button", { name: "Review" }));
  const confirmButton = await screen.findByRole("button", { name: "Confirm and submit" });
  await user.click(confirmButton);
  expect(await screen.findByRole("alertdialog", { name: "Confirm submission" })).toBeVisible();
});

it("shows the Clarify control for an unconfirmed carried item and opens its editor on Step 2", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper currentCarriedOver>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await screen.findByRole("navigation", { name: "Weekly report steps" });
  await user.click(screen.getByRole("button", { name: "Review" }));
  const preview = await screen.findByTestId("guided-preview-step");
  await user.click(within(preview).getByRole("button", { name: "Clarify: Current work" }));
  const record = await screen.findByRole("dialog", { name: "Item" });
  const field = within(record).getByRole("textbox", { name: "Item text" });
  expect(field).toHaveValue("Current work");
  expect(field).toHaveFocus();
});

it("opens Step 3 from the preview address", async () => {
  previewParams.set("step", "preview");
  render(
    <Wrapper>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  expect(await screen.findByTestId("guided-preview-step")).toBeVisible();
});

it("shows risk text in the read-only Step 3 preview, not only a count", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper coveringRisk>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await screen.findByRole("navigation", { name: "Weekly report steps" });
  await user.click(screen.getByRole("button", { name: "Review" }));
  const preview = await screen.findByTestId("guided-preview-step");
  expect(within(preview).getByText("Access unavailable")).toBeVisible();
});

it("routes inline item text edits through the persistent toolbar Undo control", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper saveDraft={realisticSaveDraft([])}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );

  const editButton = await screen.findByRole("button", {
    name: "Current work: Edit text, This week",
  });
  await user.click(editButton);
  const editor = screen.getByRole("textbox", { name: "Edit item text" });
  await user.clear(editor);
  await user.type(editor, "Refined weekly milestone{Enter}");

  expect(await screen.findByText("Refined weekly milestone")).toBeVisible();
  await user.click(screen.getByTestId("overview-undo-btn"));
  await waitFor(() => {
    expect(screen.getByText("Current work")).toBeVisible();
  });
});

it("stacks This and Next week without week tabs on narrow editable Step 2", async () => {
  vi.stubGlobal(
    "ResizeObserver",
    vi.fn(function (callback: ResizeObserverCallback) {
      const observer = {
        observe: (target: Element) => {
          if (target.classList.contains("overview-table")) {
            callback([{ contentRect: { width: 390 } }] as ResizeObserverEntry[], observer);
          }
        },
        unobserve: vi.fn(),
        disconnect: vi.fn(),
      };
      return observer;
    }),
  );
  const user = userEvent.setup();
  const { container } = render(
    <Wrapper saveDraft={realisticSaveDraft([])}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );

  await screen.findByRole("textbox", {
    name: "Add what happened — Payments, This week",
  });
  expect(screen.queryByRole("tablist")).toBeNull();
  expect(screen.queryByRole("tab")).toBeNull();
  expect(container.querySelector(".overview-table")).not.toHaveAttribute("data-week");
  const nextInput = screen.getByRole("textbox", {
    name: "Plan something — Payments, Next week",
  });
  expect(
    screen.getByRole("textbox", { name: "Add what happened — Payments, This week" }),
  ).toBeVisible();
  expect(nextInput).toBeVisible();
  await user.type(nextInput, "Ship idempotency audit{Enter}");
  expect(await screen.findByText("Ship idempotency audit")).toBeVisible();
});

function FormOrSlides() {
  const [slides, setSlides] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setSlides(!slides);
        }}
      >
        Switch view
      </button>
      <LeadForm reportId={REPORT_ID} mode={slides ? "slides" : "overview"} />
    </>
  );
}

it("returns to the Write step when an unfinished item is still open after Slides", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper inputProvider predecessorItem={PRIOR_ITEM}>
      <FormOrSlides />
    </Wrapper>,
  );
  await screen.findByTestId("guided-carry-step");
  await user.click(screen.getByRole("button", { name: "This and next" }));
  const form = { name: "Add item for Payments, current week" };
  await user.type(
    await screen.findByRole("textbox", { name: "Add what happened — Payments, This week" }),
    "Vendor access granted",
  );
  expect(await screen.findByRole("form", form)).toBeVisible();

  // fireEvent keeps focus in the entry, so the switch does not save it on blur.
  fireEvent.click(screen.getByRole("button", { name: "Switch view" }));
  await waitFor(() => {
    expect(screen.queryByRole("form", form)).toBeNull();
  });
  fireEvent.click(screen.getByRole("button", { name: "Switch view" }));

  expect(await screen.findByRole("form", form)).toBeVisible();
  expect(screen.getByDisplayValue("Vendor access granted")).toBeVisible();
  expect(screen.queryByTestId("guided-carry-step")).toBeNull();
});

it("shows a failed open-work read on Step 1 and clears it after a retry", async () => {
  const user = userEvent.setup();
  let failing = true;
  render(
    <Wrapper predecessorItem={PRIOR_ITEM} failOpenWork={() => failing}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await screen.findByTestId("guided-carry-step");
  const retry = await screen.findByRole("button", { name: "Retry open work" });
  expect(retry).toBeVisible();

  failing = false;
  await user.click(retry);
  await waitFor(() => {
    expect(screen.queryByRole("button", { name: "Retry open work" })).toBeNull();
  });
  expect(screen.getByTestId("guided-carry-step")).toBeVisible();
});
