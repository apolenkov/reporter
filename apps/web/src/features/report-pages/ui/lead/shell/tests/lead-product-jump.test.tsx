// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { afterEach, expect, it, vi } from "vitest";

import { requestJumpTarget } from "../../../../../../shared/lib/keyboard/keyboard-events";
import { KeyboardCommandsProvider } from "../../../../../keyboard-commands";
import { GuidedWeeklyShell } from "../guided-weekly-flow/guided-weekly-shell";
import type { GuidedWeeklyFlowHandle } from "../guided-weekly-flow/use-guided-weekly-flow";
import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import { resetLandingEntryFocus } from "../retained-record-copy-form/use-landing-entry-focus";
import { PROJECT_ID, REPORT_ID, SECOND_PROJECT_ID, Wrapper } from "./lead-status-overview.fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => {
  window.history.replaceState(null, "", "/");
  resetLandingEntryFocus();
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

function renderReport() {
  render(
    <Wrapper predecessorItem={PRIOR_ITEM}>
      <KeyboardCommandsProvider>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </KeyboardCommandsProvider>
    </Wrapper>,
  );
}

it("keeps the first step free of submit and reaches review after continue", async () => {
  const user = userEvent.setup();
  renderReport();
  await screen.findByTestId("guided-carry-step");
  expect(screen.queryByTestId("lead-completion-submit")).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Continue to this and next week" }));
  const submit = await screen.findByTestId("lead-completion-submit");
  expect(submit).toHaveAccessibleName("Next → Review");
});

async function jumpToAnalytics(user: UserEvent) {
  await user.keyboard("{Control>}k{/Control}");
  await user.click(await screen.findByRole("option", { name: "Analytics" }));
}

async function expectStep2WithAnalyticsEntryFocused() {
  await waitFor(() => {
    expect(
      screen.getByRole("textbox", { name: "Add what happened — Analytics, This week" }),
    ).toHaveFocus();
  });
  expect(screen.getByRole("button", { name: "This and next" })).toHaveAttribute(
    "aria-current",
    "step",
  );
}

it("shares a wrapping row between the write steps and the single fold action", async () => {
  const user = userEvent.setup();
  renderReport();
  await screen.findByTestId("guided-carry-step");
  expect(screen.queryByRole("button", { name: "Collapse all sections" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "This and next" }));

  const tabs = screen.getByRole("button", { name: "This and next" }).closest("nav");
  const row = tabs?.parentElement;
  expect(row).toHaveClass("flex", "flex-wrap");
  const fold = screen.getByRole("button", { name: "Collapse all sections" });
  expect(row).toContainElement(fold);
  await user.click(fold);
  await user.click(screen.getByRole("button", { name: "Expand all sections" }));
  expect(
    screen.getByRole("textbox", { name: "Add what happened — Analytics, This week" }),
  ).toBeVisible();
});

it("jumps to a product from Step 1", async () => {
  const user = userEvent.setup();
  renderReport();
  await screen.findByTestId("guided-carry-step");

  await jumpToAnalytics(user);

  await expectStep2WithAnalyticsEntryFocused();
});

it("offers no next-week field of a report that takes no records", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper submitted>
      <KeyboardCommandsProvider>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </KeyboardCommandsProvider>
    </Wrapper>,
  );
  await waitFor(() => {
    expect(document.getElementById(`product:${SECOND_PROJECT_ID}`)).toBeInTheDocument();
  });

  await user.keyboard("{Control>}k{/Control}");

  expect(await screen.findByRole("option", { name: "Analytics" })).toBeVisible();
  expect(screen.queryByRole("option", { name: "Analytics: next week" })).toBeNull();
});

it("focuses the product in the Step 3 preview, where it is already on the page", async () => {
  const user = userEvent.setup();
  renderReport();
  await screen.findByTestId("guided-carry-step");
  await user.click(screen.getByRole("button", { name: "Review" }));
  await screen.findByTestId("guided-preview-step");

  await jumpToAnalytics(user);

  await waitFor(() => {
    expect(document.getElementById(`product:${SECOND_PROJECT_ID}`)).toHaveFocus();
  });
  expect(screen.getByTestId("guided-preview-step")).toBeInTheDocument();
});

it("opens Step 2 for an address that names a product", async () => {
  window.history.replaceState(null, "", `#product:${SECOND_PROJECT_ID}`);
  renderReport();

  await waitFor(() => {
    expect(screen.getByRole("button", { name: "This and next" })).toHaveAttribute(
      "aria-current",
      "step",
    );
  });
  expect(screen.queryByTestId("guided-carry-step")).not.toBeInTheDocument();
});

it("submits without asking for statuses: they follow the risks", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper unsetAnalyticsStatus>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await screen.findByRole("navigation", { name: "Weekly report steps" });
  await user.click(screen.getByRole("button", { name: "Review" }));
  const preview = await screen.findByTestId("guided-preview-step");
  await user.click(within(preview).getByRole("link", { name: /Analytics/i }));
  fireEvent.paste(
    await screen.findByRole("textbox", { name: "Add what happened — Analytics, This week" }),
    { clipboardData: { getData: () => "Closed Q3 funnel report\nValidated cohort metrics" } },
  );
  await screen.findByText("Closed Q3 funnel report");
  await user.click(screen.getByRole("button", { name: "Review" }));
  const submit = await screen.findByRole("button", { name: "Submit" });
  await waitFor(() => {
    expect(submit).toHaveAttribute("aria-disabled", "false");
  });
  await user.click(submit);
  expect(await screen.findByRole("alertdialog")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Set statuses first" })).toBeNull();
});

function shell(setStep: GuidedWeeklyFlowHandle["setStep"], pendingInput: boolean) {
  const guided = { reportId: REPORT_ID, step: "write", setStep, carriedItems: [] } as unknown;
  return (
    <GuidedWeeklyShell
      active
      guided={guided as GuidedWeeklyFlowHandle}
      model={{ units: [] } as never}
      health={{ units: [], blocked: 0, atRisk: 0, missing: 0, marked: 0, total: 0 }}
      readiness={{ blockingIssues: [] } as never}
      hasUnansweredPlans={false}
      pendingInput={pendingInput}
      canStartAction
      onOpenWork={vi.fn()}
      onClarifyRecord={vi.fn()}
      onRequestSubmit={vi.fn()}
      openWork={{} as never}
      writeBody={<p>Step 2 body</p>}
    />
  );
}

it("keeps the step while there is unsaved input and stops listening once gone", () => {
  const setStep = vi.fn();
  const view = render(shell(setStep, true));
  act(() => {
    requestJumpTarget(`product:${PROJECT_ID}`);
  });
  expect(setStep).not.toHaveBeenCalled();

  view.rerender(shell(setStep, false));
  act(() => {
    requestJumpTarget("lead:someone");
  });
  expect(setStep).not.toHaveBeenCalled();
  act(() => {
    requestJumpTarget(`product:${PROJECT_ID}`);
  });
  expect(setStep).toHaveBeenCalledExactlyOnceWith("write");

  view.unmount();
  act(() => {
    requestJumpTarget(`product:${PROJECT_ID}`);
  });
  expect(setStep).toHaveBeenCalledOnce();
});

it("opens a linked risk on the writing step and focuses its row", async () => {
  const id = "show-in-report:risk:a0000000-0000-4000-8000-000000000099";
  window.history.replaceState(null, "", `#${id}`);
  render(
    <Wrapper coveringRisk predecessorItem={PRIOR_ITEM}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await waitFor(() => {
    expect(document.getElementById(id)).toHaveFocus();
  });
  expect(screen.getByRole("button", { name: "This and next" })).toHaveAttribute(
    "aria-current",
    "step",
  );
  expect(document.getElementById(id)?.closest("article")).toHaveAttribute(
    "id",
    `product:${PROJECT_ID}`,
  );
});
