import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";

import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import { PROJECT_ID, REPORT_ID, Wrapper } from "../tests/lead-status-overview.fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => vi.unstubAllGlobals());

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

it("defaults to Step 2 without carry items and hides the stepper on submitted reports", async () => {
  const { unmount } = render(
    <Wrapper>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  expect(await screen.findByRole("navigation", { name: "Weekly report steps" })).toBeVisible();
  expect(screen.getByRole("combobox", { name: "Select reporting period" })).toHaveTextContent(
    /Aug 31/,
  );
  expect(screen.queryByTestId("guided-carry-step")).toBeNull();
  expect(screen.queryByText("Last week")).toBeNull();
  expect(screen.getAllByText("This week")[0]).toBeVisible();
  expect(screen.getAllByText("Next week")[0]).toBeVisible();
  unmount();

  render(
    <Wrapper submitted predecessorItem={PRIOR_ITEM}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  expect(await screen.findByText("This report is read-only.")).toBeVisible();
  expect(screen.queryByRole("navigation", { name: "Weekly report steps" })).toBeNull();
});

it("batch-carries predecessor work with confirmation while preserving lineage and published guard", async () => {
  const user = userEvent.setup();
  const savedPayloads: unknown[] = [];
  render(
    <Wrapper predecessorItem={PRIOR_ITEM} saveDraft={realisticSaveDraft(savedPayloads)}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );

  const carryStep = await screen.findByTestId("guided-carry-step");
  expect(within(carryStep).getByText("Finish gateway migration")).toBeVisible();
  expect(within(carryStep).getByText(/Checkboxes copy items into This week/i)).toBeVisible();

  await user.click(
    within(carryStep).getByRole("checkbox", {
      name: "Select to carry: Finish gateway migration",
    }),
  );
  await user.click(within(carryStep).getByRole("button", { name: /Carry to This week/ }));
  expect(within(carryStep).getByText(/cannot delete them or undo this carry/i)).toBeVisible();
  const confirmCarry = within(carryStep).getByRole("button", { name: "Confirm carry" });
  expect(confirmCarry).toBeVisible();

  await user.click(confirmCarry);
  await waitFor(() =>
    expect(within(carryStep).getByText(/No unfinished items remain from last week/)).toBeVisible(),
  );
  const carriedSummary = within(carryStep).getByTestId("guided-carried-summary");
  expect(within(carriedSummary).getByText("Finish gateway migration")).toBeVisible();
  expect(within(carriedSummary).getByText("In This week")).toBeVisible();

  const lastSaved = savedPayloads.at(-1) as {
    items: { id?: string; stableId?: string; text: string }[];
  };
  const carried = lastSaved.items.find((entry) => entry.text === "Finish gateway migration");
  expect(carried?.stableId).toBe(PRIOR_ITEM.stableId);
  expect(carried?.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
  expect(screen.queryByTestId("overview-undo-btn")).toBeNull();

  await user.click(screen.getByRole("button", { name: /2\. Write & plan/ }));
  expect(await screen.findByText("Finish gateway migration")).toBeVisible();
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
  await waitFor(() => expect(screen.queryByText("Alpha billing task")).toBeNull());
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
  expect(screen.getByText(/1 this week · 1 planned/)).toBeVisible();
  const continueStep3 = screen.getByRole("button", {
    name: "Continue to Step 3: Preview & submit",
  });
  await user.click(continueStep3);
  const preview = await screen.findByTestId("guided-preview-step");
  expect(within(preview).getByText(/Preview · Head view/i)).toBeVisible();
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

  await user.click(screen.getByRole("button", { name: /3\. Preview & submit/ }));
  const confirmButton = await screen.findByRole("button", { name: "Confirm and submit" });
  await user.click(confirmButton);
  expect(await screen.findByRole("alertdialog", { name: "Confirm submission" })).toBeVisible();
});

it("routes inline item text edits through the persistent toolbar Undo control", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper saveDraft={realisticSaveDraft([])}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );

  const editButton = await screen.findByRole("button", {
    name: "Edit text: Current work, This week",
  });
  await user.click(editButton);
  const editor = screen.getByRole("textbox", { name: "Edit item text" });
  await user.clear(editor);
  await user.type(editor, "Refined weekly milestone{Enter}");

  expect(await screen.findByText("Refined weekly milestone")).toBeVisible();
  await user.click(screen.getByTestId("overview-undo-btn"));
  await waitFor(() => expect(screen.getByText("Current work")).toBeVisible());
});

it("exposes Next week plan entry on narrow Step 2 viewports and saves a new plan item", async () => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private readonly callback: ResizeObserverCallback) {}
      observe(target: Element) {
        if (target.classList.contains("overview-table")) {
          this.callback([{ contentRect: { width: 390 } }] as ResizeObserverEntry[], this);
        }
      }
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
  const user = userEvent.setup();
  render(
    <Wrapper saveDraft={realisticSaveDraft([])}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );

  const nextTab = await screen.findByRole("tab", { name: /^Next week \(1\)/ });
  expect(nextTab).toBeVisible();
  await user.click(nextTab);
  expect(nextTab).toHaveAttribute("aria-selected", "true");
  expect(screen.getByText("Next work")).toBeVisible();

  const planInput = screen.getByRole("textbox", { name: "Plan something — Payments, Next week" });
  await user.type(planInput, "Ship idempotency audit{Enter}");
  expect(await screen.findByText("Ship idempotency audit")).toBeVisible();
});

function FormOrSlides() {
  const [slides, setSlides] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setSlides(!slides)}>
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
  await user.click(screen.getByRole("button", { name: /2\. Write & plan/ }));
  const form = { name: "Add item for Payments, current week" };
  await user.type(
    await screen.findByRole("textbox", { name: "Add what happened — Payments, This week" }),
    "Vendor access granted",
  );
  expect(await screen.findByRole("form", form)).toBeVisible();

  // fireEvent keeps focus in the entry, so the switch does not save it on blur.
  fireEvent.click(screen.getByRole("button", { name: "Switch view" }));
  await waitFor(() => expect(screen.queryByRole("form", form)).toBeNull());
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
  await waitFor(() => expect(screen.queryByRole("button", { name: "Retry open work" })).toBeNull());
  expect(screen.getByTestId("guided-carry-step")).toBeVisible();
});
