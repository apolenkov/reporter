import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { AutosaveSnapshot } from "../../../../report-sections/client";
import { OverviewWeekGrid } from "../../../../report-sections/ui/overview-week-grid/overview-week-grid";
import { LeadCompletionActions } from "./lead-completion-actions";
import { focusCompletionIssue } from "./overview-completion-focus/overview-completion-focus";

const autosave: AutosaveSnapshot = {
  state: "pending",
  lastSavedAt: null,
  dirty: true,
  currentPayloadMatchesSavedBaseline: false,
  isInFlight: false,
  forceSave: vi.fn(() => Promise.resolve()),
};

const NARROW_GRID_WIDTH = 768;
const WIDE_GRID_WIDTH = 1280;

function jumpToNextWeekRecord(width: number): Element | null {
  vi.stubGlobal(
    "ResizeObserver",
    vi.fn(function (notify: ResizeObserverCallback) {
      const observer: ResizeObserver = {
        observe: () => {
          notify([{ contentRect: { width } }] as ResizeObserverEntry[], observer);
        },
        unobserve: vi.fn(),
        disconnect: vi.fn(),
      };
      return observer;
    }),
  );
  try {
    const { container } = render(
      <OverviewWeekGrid
        plans={0}
        planCount={0}
        answered={0}
        firstPlanId={undefined}
        showProgress={false}
      >
        <article>
          <div data-overview-lineage-lane="next">
            <button data-overview-focus="title:next:record">Next record</button>
          </div>
        </article>
      </OverviewWeekGrid>,
    );
    act(() => {
      focusCompletionIssue("title:next:record");
    });
    return container.querySelector(".overview-table");
  } finally {
    vi.unstubAllGlobals();
  }
}

describe("LeadCompletionActions", () => {
  it.each(["idle", "pending", "saving", "saved"] as const)(
    "does not render a Save control for %s autosave",
    (state) => {
      render(
        <LeadCompletionActions
          autosave={{ ...autosave, state }}
          onSubmit={vi.fn()}
          onReviewPending={vi.fn()}
          submitDisabled={false}
          label="Completion"
        />,
      );
      expect(screen.getAllByRole("button")).toHaveLength(1);
    },
  );

  it("keeps the review jump usable when schema errors hide carried blockers", async () => {
    render(
      <>
        <button data-overview-focus="confirm:current:carried">Carried status</button>
        <LeadCompletionActions
          autosave={autosave}
          onSubmit={vi.fn()}
          onReviewPending={() => {
            focusCompletionIssue();
          }}
          submitDisabled
          pendingReviewCount={1}
          label="Completion"
        />
      </>,
    );
    await userEvent.click(screen.getByRole("button", { name: "1 to review" }));
    expect(screen.getByRole("button", { name: "Carried status" })).toHaveFocus();
  });

  // jsdom applies no container query, so a narrow jump can only prove the week
  // switch; whether the record takes focus is checked on the wide grid.
  it("switches to the next week tab after a jump there on a narrow grid", () => {
    const table = jumpToNextWeekRecord(NARROW_GRID_WIDTH);
    expect(table).toHaveAttribute("data-week", "next");
    expect(screen.getByRole("tab", { name: "Next" })).toHaveAttribute("aria-selected", "true");
  });

  it("focuses a next week record without switching weeks on a wide grid", () => {
    const table = jumpToNextWeekRecord(WIDE_GRID_WIDTH);
    expect(table).toHaveAttribute("data-week", "current");
    expect(screen.getByRole("button", { name: "Next record" })).toHaveFocus();
  });

  it("offers Retry only after a save error", async () => {
    render(
      <LeadCompletionActions
        autosave={{ ...autosave, state: "error" }}
        onSubmit={vi.fn()}
        onReviewPending={vi.fn()}
        submitDisabled={false}
        label="Completion"
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Retry saving draft" }));
    expect(autosave.forceSave).toHaveBeenCalledOnce();
  });

  it.each(["saving", "pending", "error"] as const)(
    "retains focused Retry through in-flight %s and Saved, then focuses Submit",
    async (state) => {
      try {
        const user = userEvent.setup();
        const forceSave = vi.fn().mockResolvedValue(undefined);
        const props = {
          onSubmit: vi.fn(),
          onReviewPending: vi.fn(),
          submitDisabled: false,
          label: "Completion",
        };
        const { rerender } = render(
          <LeadCompletionActions
            {...props}
            autosave={{ ...autosave, state: "error", forceSave }}
          />,
        );
        const retry = screen.getByRole("button", {
          name: "Retry saving draft",
        });
        await user.tab();
        expect(retry).toHaveFocus();
        await user.keyboard("{Enter}");
        expect(forceSave).toHaveBeenCalledOnce();
        vi.useFakeTimers();

        rerender(
          <LeadCompletionActions
            {...props}
            autosave={{ ...autosave, state, isInFlight: true, forceSave }}
          />,
        );
        const saving = screen.getByRole("button", { name: "Saving draft" });
        expect(saving).toBe(retry);
        expect(saving).toHaveFocus();
        expect(saving).toHaveAttribute("aria-disabled", "true");
        expect(saving).toHaveAttribute("aria-busy", "true");
        expect(saving.querySelector("svg.animate-spin")).not.toBeNull();
        saving.click();
        expect(forceSave).toHaveBeenCalledOnce();

        rerender(
          <LeadCompletionActions
            {...props}
            autosave={{ ...autosave, state: "saved", dirty: false, forceSave }}
          />,
        );
        expect(screen.getByRole("button", { name: "Saved draft" })).toBe(retry);
        expect(retry).toHaveFocus();
        expect(retry).not.toHaveAttribute("aria-busy");
        expect(screen.getByTestId("save-now-check")).toBeVisible();
        await act(() => vi.advanceTimersByTimeAsync(1499));
        expect(screen.getByRole("button", { name: "Saved draft" })).toBe(retry);
        await act(() => vi.advanceTimersByTimeAsync(1));
        expect(screen.queryByRole("button", { name: /sav/i })).toBeNull();
        expect(screen.getByRole("button", { name: "Submit" })).toHaveFocus();
      } finally {
        vi.useRealTimers();
      }
    },
  );

  it("keeps keyboard focus in completion actions when Submit is blocked after Retry", async () => {
    vi.useFakeTimers();
    try {
      const props = {
        onSubmit: vi.fn(),
        onReviewPending: vi.fn(),
        submitDisabled: true,
        submitDisabledReason: "Review carried work.",
        label: "Completion",
      };
      const { rerender } = render(
        <LeadCompletionActions {...props} autosave={{ ...autosave, state: "error" }} />,
      );
      screen.getByRole("button", { name: "Retry saving draft" }).focus();
      rerender(<LeadCompletionActions {...props} autosave={{ ...autosave, state: "saved" }} />);
      await act(() => vi.advanceTimersByTimeAsync(1500));
      expect(screen.getByRole("group", { name: "Completion" })).toHaveFocus();
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not steal focus when the user leaves Retry before its Saved flash ends", async () => {
    vi.useFakeTimers();
    try {
      const props = {
        onSubmit: vi.fn(),
        onReviewPending: vi.fn(),
        submitDisabled: false,
        label: "Completion",
      };
      const { rerender } = render(
        <>
          <input aria-label="Report note" />
          <LeadCompletionActions {...props} autosave={{ ...autosave, state: "error" }} />
        </>,
      );
      screen.getByRole("button", { name: "Retry saving draft" }).focus();
      rerender(
        <>
          <input aria-label="Report note" />
          <LeadCompletionActions {...props} autosave={{ ...autosave, state: "saved" }} />
        </>,
      );
      const note = screen.getByRole("textbox", { name: "Report note" });
      note.focus();
      await act(() => vi.advanceTimersByTimeAsync(1500));
      expect(screen.queryByRole("button", { name: /sav/i })).toBeNull();
      expect(note).toHaveFocus();
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps Retry available and focused when the retry fails again", () => {
    const props = {
      onSubmit: vi.fn(),
      onReviewPending: vi.fn(),
      submitDisabled: false,
      label: "Completion",
    };
    const { rerender } = render(
      <LeadCompletionActions {...props} autosave={{ ...autosave, state: "error" }} />,
    );
    const retry = screen.getByRole("button", { name: "Retry saving draft" });
    retry.focus();
    rerender(
      <LeadCompletionActions
        {...props}
        autosave={{ ...autosave, state: "saving", isInFlight: true }}
      />,
    );
    rerender(<LeadCompletionActions {...props} autosave={{ ...autosave, state: "error" }} />);
    expect(screen.getByRole("button", { name: "Retry saving draft" })).toBe(retry);
    expect(retry).toHaveFocus();
    expect(retry).toBeEnabled();
    expect(retry).not.toHaveAttribute("aria-busy");
  });

  it("shows the disabled reason next to Submit without relying on hover", () => {
    render(
      <LeadCompletionActions
        autosave={autosave}
        onSubmit={vi.fn()}
        onReviewPending={vi.fn()}
        submitDisabled
        submitDisabledReason="Review the carried work."
        label="Completion"
      />,
    );
    const reason = screen.getByText("Review the carried work.");
    expect(reason).toBeVisible();
    expect(screen.getByRole("button", { name: "Submit" })).toHaveAccessibleDescription(
      "Review the carried work.",
    );
  });
  it("keeps completion actions limited to Submit outside save failures", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const props = {
      autosave,
      onSubmit,
      onReviewPending: vi.fn(),
      submitDisabled: false,
    };
    render(
      <div dir="rtl">
        <LeadCompletionActions {...props} label="Header completion actions" />
      </div>,
    );
    const header = screen.getByRole("group", {
      name: "Header completion actions",
    });

    expect(within(header).queryByRole("button", { name: "+ Add" })).toBeNull();
    await user.click(within(header).getByRole("button", { name: "Submit" }));
    expect(within(header).queryByRole("button", { name: /sav/i })).toBeNull();
    expect(onSubmit).toHaveBeenCalledOnce();
    expect(autosave.forceSave).not.toHaveBeenCalled();
  });

  it("floors every header action at the mobile touch target without changing desktop density", () => {
    render(
      <LeadCompletionActions
        autosave={autosave}
        onSubmit={vi.fn()}
        onReviewPending={vi.fn()}
        submitDisabled={false}
        label="Header completion actions"
      />,
    );

    const group = screen.getByRole("group", {
      name: "Header completion actions",
    });
    expect(group.className).toContain("max-md:[&_button]:min-h-[var(--touch-target-min)]");
    expect(group.className).toContain("max-md:[&_button]:min-w-[var(--touch-target-min)]");
    expect(group.className).toContain("[&_button]:min-h-10");
  });
  it("counts pending review in the header presentation and blocks Submit", async () => {
    const onReviewPending = vi.fn();
    const props = {
      autosave,
      onSubmit: vi.fn(),
      submitDisabled: true,
      submitDisabledReason: "Review the carried work.",
      onReviewPending,
    };
    const { rerender } = render(
      <LeadCompletionActions {...props} pendingReviewCount={2} label="Header completion actions" />,
    );
    const header = screen.getByRole("group", {
      name: "Header completion actions",
    });
    await userEvent.click(within(header).getByRole("button", { name: "2 to review" }));
    expect(onReviewPending).toHaveBeenCalledOnce();
    expect(within(header).getByRole("button", { name: "Submit" })).toBeDisabled();
    expect(within(header).getByRole("button", { name: "Submit" })).toHaveAccessibleDescription(
      "Review the carried work.",
    );

    rerender(
      <LeadCompletionActions {...props} pendingReviewCount={0} label="Header completion actions" />,
    );
    expect(screen.queryByText(/to review/)).toBeNull();
  });

  it("keeps Submit the resting forward primary while Retry is busy", () => {
    const props = {
      onSubmit: vi.fn(),
      onReviewPending: vi.fn(),
      submitDisabled: false,
      label: "Completion",
    };
    const { rerender } = render(
      <LeadCompletionActions {...props} autosave={{ ...autosave, state: "error" }} />,
    );
    const submit = screen.getByRole("button", { name: "Submit" });
    const retry = screen.getByRole("button", { name: "Retry saving draft" });
    expect(submit).toHaveAttribute("data-variant", "default");
    // The resting Retry is a neutral outline control, never a second primary.
    expect(retry).toHaveAttribute("data-variant", "outline");

    rerender(
      <LeadCompletionActions
        {...props}
        autosave={{ ...autosave, state: "saving", isInFlight: true }}
      />,
    );
    const busy = screen.getByRole("button", { name: "Saving draft" });
    expect(busy).toBe(retry);
    // Accent while in flight is the one transient exemption; Submit keeps the
    // single resting accent fill beside it.
    expect(busy).toHaveAttribute("data-variant", "default");
    expect(submit).toHaveAttribute("data-variant", "default");
  });
});

it.each(["impact", "mitigation", "deadline"])(
  "opens nested panels and focuses only the requested %s field",
  (field) => {
    render(
      <article>
        <button
          aria-expanded="false"
          aria-controls="card-body"
          data-unit-collapse=""
          onClick={() => document.getElementById("card-body")?.removeAttribute("inert")}
        >
          Expand
        </button>
        <div id="card-body" inert>
          <button
            aria-controls="records"
            aria-expanded="false"
            onClick={() => document.getElementById("records")?.removeAttribute("inert")}
          >
            Records
          </button>
          <div id="records" inert>
            <button
              data-overview-focus="finish-risk:one"
              data-record-field="impact"
              onClick={() => document.getElementById("editor")?.removeAttribute("hidden")}
            >
              Edit
            </button>
          </div>
          <form id="editor" hidden>
            <button
              type="button"
              aria-expanded="false"
              aria-controls="record-details"
              onClick={() => document.getElementById("record-details")?.removeAttribute("hidden")}
            >
              Details
            </button>
            <div id="record-details" hidden>
              <textarea name="impact" aria-label="impact" />
              <textarea name="mitigation" aria-label="mitigation" />
              <input name="deadline" aria-label="deadline" />
            </div>
          </form>
        </div>
      </article>,
    );
    act(() => {
      focusCompletionIssue(`finish-risk:one/${field}`);
    });
    expect(screen.getByLabelText(field)).toBeVisible();
    expect(screen.getByLabelText(field)).toHaveFocus();
    expect(screen.getByText("Edit").closest("[inert]")).toBeNull();
  },
);

it.each(["impact", "mitigation", "deadline"])(
  "focuses %s in the record dialog outside the article, leaving other forms alone",
  (field) => {
    render(
      <>
        <article>
          <button
            data-overview-focus="finish-risk:one"
            data-record-field="impact"
            onClick={() => document.getElementById("composer")?.removeAttribute("hidden")}
          >
            Edit
          </button>
          <form>
            <textarea name={field} aria-label="Other row" />
          </form>
        </article>
        <div
          id="composer"
          role="dialog"
          aria-label="Edit risk"
          data-record-composer="finish-risk:one"
          hidden
        >
          <form>
            <textarea name="text" aria-label="Risk" />
            <textarea name="impact" aria-label="Impact" />
            <textarea name="mitigation" aria-label="Mitigation" />
            <input name="deadline" aria-label="Deadline" />
          </form>
        </div>
      </>,
    );
    act(() => {
      focusCompletionIssue(`finish-risk:one/${field}`);
    });
    const dialog = screen.getByRole("dialog", { name: "Edit risk" });
    expect(within(dialog).getByLabelText(new RegExp(field, "iu"))).toHaveFocus();
  },
);
