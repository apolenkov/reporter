// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { GuidedCarryStep } from "../guided-weekly-flow/guided-carry-step";
import { GuidedWeeklyShell } from "../guided-weekly-flow/guided-weekly-shell";
import type { GuidedWeeklyFlowHandle } from "../guided-weekly-flow/use-guided-weekly-flow";
import { REPORT_ID } from "./lead-status-overview.fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => "/reporter/report/r",
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
const WARNING = /Last week's report stays unchanged/i;

function renderEmptyStep(busy: boolean, historyIncomplete = false, historyFailed = false) {
  return render(
    <GuidedCarryStep
      candidates={[]}
      carriedItems={[]}
      choices={{}}
      pauseReasons={{}}
      pauseReasonsChecked={false}
      tally={{ current: 0, next: 0, pause: 0 }}
      pendingCount={0}
      selectedIds={new Set<string>()}
      selectionCount={0}
      allMarkableSelected={false}
      busy={busy}
      historyIncomplete={historyIncomplete}
      historyFailed={historyFailed}
      actionsDisabled={false}
      onChoose={vi.fn()}
      onPauseReason={vi.fn()}
      onToggleSelected={vi.fn()}
      onSelectAllRows={vi.fn()}
      onChooseForSelected={vi.fn()}
      onApply={vi.fn()}
      onVerdict={vi.fn()}
      onKeptNext={vi.fn()}
      onOpenWork={vi.fn()}
      onContinue={vi.fn()}
    />,
  );
}

it("keeps the carry warning on screen until the write of the last rows ends", () => {
  const { unmount } = renderEmptyStep(true);
  expect(screen.getAllByText(WARNING)).toHaveLength(1);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  unmount();

  renderEmptyStep(false);
  expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
});

it("does not claim that no work remains while the earlier work read is incomplete", () => {
  renderEmptyStep(false, true);
  expect(screen.getByRole("status")).toHaveTextContent("Earlier work is not fully loaded yet");
  expect(screen.queryByText(/No unfinished items remain from last week/)).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /this and next week/i })).toHaveAttribute(
    "data-variant",
    "outline",
  );
});

it("claims neither that nothing remains nor that a check is running after a failure", () => {
  renderEmptyStep(false, false, true);
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  expect(screen.queryByText(/No unfinished items remain from last week/)).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /this and next week/i })).toHaveAttribute(
    "data-variant",
    "outline",
  );
});

const CARRY_STEP = {
  reportId: REPORT_ID,
  step: "carry",
  setStep: vi.fn(),
  candidates: [],
  selectedIds: new Set<string>(),
  selectionCount: 0,
  allMarkableSelected: false,
  carriedItems: [],
  choices: {},
  pauseReasons: {},
  pauseReasonsChecked: false,
  applyFailureMessage: null,
  tally: { current: 0, next: 0, pause: 0 },
  pendingCount: 0,
  pendingCarryCount: 0,
  placedCarryCount: 0,
  carryBusy: false,
} as unknown as GuidedWeeklyFlowHandle;

it("shows the failed history read with a retry instead of asking to come back", () => {
  const retry = vi.fn();
  const step = (isLoading: boolean) => (
    <GuidedWeeklyShell
      active
      guided={CARRY_STEP}
      model={{ units: [] } as never}
      health={{ units: [], blocked: 0, atRisk: 0, missing: 0, marked: 0, total: 0 }}
      readiness={{ blockingIssues: [] } as never}
      hasUnansweredPlans={false}
      pendingInput={false}
      canStartAction
      submitDisabled={false}
      onVerdict={vi.fn()}
      onOpenWork={vi.fn()}
      onClarifyRecord={vi.fn()}
      onRequestSubmit={vi.fn()}
      openWork={{
        openItems: [],
        terminalItems: [],
        isLoading,
        error: "Earlier work could not be loaded.",
        retry,
      }}
      writeBody={<p>Step 2 body</p>}
    />
  );
  const { rerender } = render(step(false));
  expect(screen.getByText("Earlier work could not be loaded.")).toBeVisible();
  const button = screen.getByRole("button", { name: "Retry open work" });
  button.focus();
  fireEvent.click(button);
  expect(retry).toHaveBeenCalledOnce();
  expect(screen.queryByText(/Earlier work is not fully loaded yet/)).toBeNull();
  expect(screen.queryByText(/No unfinished items remain from last week/)).toBeNull();
  rerender(step(true));
  expect(screen.getByText(/Checking earlier work/u)).toBeVisible();
  expect(screen.getByRole("button", { name: "Retry open work" })).toBe(button);
  expect(button).toHaveFocus();
  rerender(step(false));
  expect(screen.queryByText(/Checking earlier work/u)).toBeNull();
});

it("keeps the carry controls above the transient history notice", () => {
  renderEmptyStep(true, true);
  const warning = screen.getByText(WARNING);
  const notice = screen.getByText(/Earlier work is not fully loaded yet/);
  expect(warning.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});
