import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { LeadOpenWorkHistoryOccurrence, ReportSectionReadModel } from "@weeklyreport/shared";
import { afterEach, expect, it, vi } from "vitest";

import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import { PROJECT_ID, REPORT_ID, Wrapper } from "../tests/lead-status-overview.fixtures";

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
      getData: () => "Alpha billing task\nBeta retry policy\nCurrent work",
    },
  });

  expect(await screen.findByText("Alpha billing task")).toBeVisible();
  expect(screen.getByText("Beta retry policy")).toBeVisible();

  await user.click(screen.getByRole("button", { name: "1 comment: Alpha billing task" }));
  const replyBox = await screen.findByLabelText(/Reply to/);
  await user.type(replyBox, "Will share details shortly");
  await user.click(screen.getByRole("button", { name: "Close comments" }));

  const notice = "Added 3, 1 already existed";
  const undoPaste = () => {
    const panel = screen.getByText(notice).closest<HTMLElement>('[role="status"]');
    if (!panel) throw new Error("Missing paste summary");
    return within(panel).getByRole("button", { name: "Undo" });
  };
  expect(screen.queryByTestId("overview-undo-btn")).toBeNull();
  await user.click(undoPaste());

  expect(
    screen.getByRole("button", { name: "Alpha billing task: Edit text, This week" }),
  ).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Beta retry policy: Edit text, This week" }),
  ).toBeVisible();
  expect(undoPaste()).toBeVisible();

  await user.click(screen.getByRole("button", { name: "1 comment: Alpha billing task" }));
  expect(await screen.findByLabelText(/Reply to/)).toHaveValue("Will share details shortly");
  await user.clear(screen.getByLabelText(/Reply to/));
  await user.click(screen.getByRole("button", { name: "Close comments" }));

  await user.click(undoPaste());
  await waitFor(() => {
    expect(
      screen.queryByRole("button", { name: "Alpha billing task: Edit text, This week" }),
    ).toBeNull();
  });
  expect(
    screen.queryByRole("button", { name: "Beta retry policy: Edit text, This week" }),
  ).toBeNull();
  expect(screen.queryByText(notice)).toBeNull();
  expect(screen.getByText("Current work")).toBeVisible();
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
      product: within(analytics).queryByText("No status")?.textContent,
      risk: within(payments).queryByText("Blocked")?.textContent,
      showsStages: analytics.textContent.includes("Analysis"),
      automaticGreen: analytics.textContent.includes("On track"),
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
    product: "No status",
    risk: "Blocked",
    showsStages: false,
    automaticGreen: false,
  });
  expect(before).toEqual(sent);
});
