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
const HINT = /Each answer is saved at once/;
const EMPTY = /No unfinished items remain from last week/;

function renderEmptyStep(history: { readonly loading?: boolean; readonly failed?: boolean } = {}) {
  return render(
    <GuidedCarryStep
      candidates={[]}
      carriedItems={[]}
      markedIds={[]}
      selectedIds={new Set<string>()}
      allMarkableSelected={false}
      writingIds={new Set<string>()}
      busy={false}
      historyLoading={history.loading ?? false}
      historyFailed={history.failed ?? false}
      actionsDisabled={false}
      onToggleSelected={vi.fn()}
      onSelectAllRows={vi.fn()}
      onAnswer={vi.fn()}
      onAnswerMarked={vi.fn()}
      onOpenWork={vi.fn()}
      onContinue={vi.fn()}
    />,
  );
}

it("holds the place of the rows and says once that earlier work is being read", () => {
  renderEmptyStep({ loading: true });
  expect(screen.getAllByTestId("guided-carry-loading-row").length).toBeGreaterThan(0);
  expect(screen.getAllByText(/Checking earlier work/u)).toHaveLength(1);
  expect(screen.queryByText(HINT)).not.toBeInTheDocument();
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  expect(screen.queryByText(EMPTY)).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /this and next week/i })).toHaveAttribute(
    "data-variant",
    "outline",
  );
});

it("says that nothing remains only after the read has ended", () => {
  renderEmptyStep();
  expect(screen.getByText(EMPTY)).toBeVisible();
  expect(screen.queryByTestId("guided-carry-loading-row")).not.toBeInTheDocument();
  expect(screen.queryByText(HINT)).not.toBeInTheDocument();
});

it("claims neither that nothing remains nor that a check is running after a failure", () => {
  renderEmptyStep({ loading: true, failed: true });
  expect(screen.queryByTestId("guided-carry-loading-row")).not.toBeInTheDocument();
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
  markedIds: [],
  allMarkableSelected: false,
  carriedItems: [],
  writingIds: new Set<string>(),
  answerFailureMessage: null,
  pendingCarryCount: 0,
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
  expect(screen.queryByText(/No unfinished items remain from last week/)).toBeNull();
  rerender(step(true));
  expect(screen.getByText(/Checking earlier work/u)).toBeVisible();
  expect(screen.getByRole("button", { name: "Retry open work" })).toBe(button);
  expect(button).toHaveFocus();
  rerender(step(false));
  expect(screen.queryByText(/Checking earlier work/u)).toBeNull();
});

it("hides the loading count below md just like the loaded selection count", () => {
  const { container } = renderEmptyStep({ loading: true });
  const count = container.querySelector('[data-reserve="888 marked"]');
  expect(count?.parentElement).toHaveClass("max-md:hidden");
});

it("reserves a fixed answer width only from md upwards", () => {
  const { container } = renderEmptyStep({ loading: true });
  const answer = container.querySelector(".carry-answer");
  expect(answer).toHaveClass("md:w-64");
  expect(answer).not.toHaveClass("sm:w-64");
});
