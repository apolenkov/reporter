// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type JSX, useState } from "react";
import { expect, it, vi } from "vitest";

import {
  type OccupiedWeek,
  OverviewPlacementConfirmation,
} from "../overview-placement-confirmation/overview-placement-confirmation";

function Harness({
  chosenWeek,
  onChoose,
}: {
  readonly chosenWeek: OccupiedWeek;
  readonly onChoose: (accept: boolean) => void;
}): JSX.Element {
  const [week, setWeek] = useState<OccupiedWeek | null>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setWeek(chosenWeek);
        }}
        disabled={week !== null}
        aria-label="Open placement prompt"
      >
        Open
      </button>
      <OverviewPlacementConfirmation
        week={week}
        choose={(accept) => {
          onChoose(accept);
          setWeek(null);
        }}
      />
    </>
  );
}

it("focuses Cancel, cancels on Escape and returns focus to the opener", async () => {
  const user = userEvent.setup();
  const onChoose = vi.fn();
  render(<Harness chosenWeek="next" onChoose={onChoose} />);
  const trigger = screen.getByRole("button", { name: "Open placement prompt" });
  await user.click(trigger);

  const dialog = screen.getByRole("alertdialog", { name: "Already planned in Next week" });
  expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus();
  expect(within(dialog).getByRole("button", { name: "Bring into This week" })).toBeInTheDocument();

  await user.keyboard("{Escape}");
  expect(onChoose).toHaveBeenCalledWith(false);
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
});

it("accepts the existing This week record and shows the safe Cancel choice", async () => {
  const user = userEvent.setup();
  const onChoose = vi.fn();
  render(<Harness chosenWeek="current" onChoose={onChoose} />);
  await user.click(screen.getByRole("button", { name: "Open placement prompt" }));

  const dialog = screen.getByRole("alertdialog", { name: "Already in This week" });
  expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus();
  await user.click(within(dialog).getByRole("button", { name: "Use the This week item" }));
  expect(onChoose).toHaveBeenCalledWith(true);
  expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});
