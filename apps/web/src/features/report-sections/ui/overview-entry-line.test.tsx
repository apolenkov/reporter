import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { OverviewEntryLine } from "./overview-entry-line";

it("keeps the entry on page focus loss and saves once when focus leaves the form", () => {
  const onSubmit = vi.fn();
  render(
    <>
      <OverviewEntryLine
        target={{
          kind: "item",
          parent: { kind: "activity", id: "a", name: "Support" },
          week: "current",
        }}
        value={{
          text: "Pending update",
          nextStepText: "",
          stageNames: [],
          status: "done",
          pausedReason: "",
        }}
        view={{
          eligibleStages: [],
          authorName: "Lead",
          errors: {},
          message: null,
          dirty: true,
          pending: false,
          canSubmit: true,
        }}
        onSubmit={onSubmit}
        onChange={vi.fn()}
        onCancel={vi.fn()}
        onDetails={vi.fn()}
      />
      <button type="button">Outside the form</button>
    </>,
  );
  const input = screen.getByRole("textbox");
  expect(input).toHaveFocus();
  // A native browser dialog can take page focus while the DOM retains its active element.
  fireEvent.focusOut(input, { relatedTarget: null });
  expect(onSubmit).not.toHaveBeenCalled();
  screen.getByRole("button", { name: "Outside the form" }).focus();
  expect(onSubmit).toHaveBeenCalledExactlyOnceWith("save-and-add-another");
});
