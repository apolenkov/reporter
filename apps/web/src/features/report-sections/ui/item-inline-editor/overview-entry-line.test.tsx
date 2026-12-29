import { fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps, ReactNode } from "react";
import { expect, it, vi } from "vitest";

import { showOnPhone } from "../../../../shared/hooks/viewport/show-on-phone.test-support";
import { OverviewEntryLine } from "./overview-entry-line";

function renderEntry(
  handlers: Partial<ComponentProps<typeof OverviewEntryLine>>,
  beside?: ReactNode,
): void {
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
        onSubmit={vi.fn()}
        onChange={vi.fn()}
        onCancel={vi.fn()}
        onDetails={vi.fn()}
        {...handlers}
      />
      {beside}
    </>,
  );
}

it.each(["outside button", "page body"])(
  "keeps the entry on window blur and saves once when focus leaves for the %s",
  (destination) => {
    const onSubmit = vi.fn();
    renderEntry({ onSubmit }, <button type="button">Outside the form</button>);
    const input = screen.getByRole("textbox");
    expect(input).toHaveClass("min-h-11", "text-base", "md:text-sm");
    expect(input).toHaveFocus();
    // A native browser dialog can take page focus while the DOM retains its active element.
    fireEvent.focusOut(input, { relatedTarget: null });
    expect(onSubmit).not.toHaveBeenCalled();
    if (destination === "outside button") {
      screen.getByRole("button", { name: "Outside the form" }).focus();
    } else {
      input.blur();
      expect(document.body).toHaveFocus();
    }
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith("save-and-add-another");
  },
);

it("opens the details in Safari, where a pressed button takes no focus, without saving", () => {
  const onSubmit = vi.fn();
  const onDetails = vi.fn();
  renderEntry({ onSubmit, onDetails });
  const details = screen.getByRole("button", { name: /details/iu });
  fireEvent.pointerDown(details);
  screen.getByRole("textbox").blur();
  fireEvent.click(details);
  expect(onSubmit).not.toHaveBeenCalled();
  expect(onDetails).toHaveBeenCalledOnce();
});

it.each(["focuses", "does not focus"])(
  "keeps the typed text unsent when the browser %s a followed link",
  (browser) => {
    const onSubmit = vi.fn();
    const onCancel = vi.fn();
    renderEntry({ onSubmit, onCancel }, <a href="/reporter/report?mode=slides">Slides</a>);
    const link = screen.getByRole("link", { name: "Slides" });
    fireEvent.pointerDown(link);
    // Safari leaves the focus on the page when a link is pressed.
    if (browser === "focuses") link.focus();
    else screen.getByRole("textbox").blur();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
  },
);

it("submits an open phone entry once with the plus button", () => {
  showOnPhone();
  try {
    const onSubmit = vi.fn();
    renderEntry({ onSubmit });
    const add = screen.getByRole("button", { name: "Add an entry, this week" });
    fireEvent.pointerDown(add);
    screen.getByRole("textbox").blur();
    fireEvent.click(add);
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith("save-and-add-another");
  } finally {
    vi.unstubAllGlobals();
  }
});
