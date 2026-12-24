import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

import { OverviewEntryLine } from "./overview-entry-line";

it.each(["outside button", "page body"])(
  "keeps the entry on window blur and saves once when focus leaves for the %s",
  (destination) => {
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

it.each(["focuses", "does not focus"])(
  "keeps the typed text unsent when the browser %s a followed link",
  (browser) => {
    const onSubmit = vi.fn();
    const onCancel = vi.fn();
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
          onCancel={onCancel}
          onDetails={vi.fn()}
        />
        <a href="/reporter/report?mode=slides">Slides</a>
      </>,
    );
    const link = screen.getByRole("link", { name: "Slides" });
    fireEvent.pointerDown(link);
    // Safari leaves the focus on the page when a link is pressed.
    if (browser === "focuses") link.focus();
    else screen.getByRole("textbox").blur();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
  },
);
