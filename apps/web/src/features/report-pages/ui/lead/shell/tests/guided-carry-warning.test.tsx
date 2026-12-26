// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { GuidedCarryStep } from "../guided-weekly-flow/guided-carry-step";

const WARNING = /Last week's report stays unchanged/i;

function renderEmptyStep(busy: boolean, historyIncomplete = false) {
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
