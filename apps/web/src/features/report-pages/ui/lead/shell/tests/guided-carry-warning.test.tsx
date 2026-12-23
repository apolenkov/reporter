// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { GuidedCarryStep } from "../guided-weekly-flow/guided-carry-step";

const WARNING = /Last week's report stays unchanged/i;

function renderEmptyStep(busy: boolean) {
  return render(
    <GuidedCarryStep
      candidates={[]}
      carriedItems={[]}
      choices={{}}
      pauseReasons={{}}
      pauseReasonsChecked={false}
      tally={{ current: 0, next: 0, pause: 0 }}
      pendingCount={0}
      busy={busy}
      actionsDisabled={false}
      onChoose={vi.fn()}
      onPauseReason={vi.fn()}
      onChooseAllThisWeek={vi.fn()}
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
