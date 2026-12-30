import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ConfirmationDialog } from "./confirmation-dialog";

const dialogOverlay = (): Element => {
  const overlay = document.querySelector('[data-slot="dialog-overlay"]');
  if (!overlay) throw new Error("dialog overlay not found");
  return overlay;
};

describe("ConfirmationDialog", () => {
  it.each([
    ["Продолжить редактирование", "Сбросить правки"],
    ["Cancel", "Discard all unsaved changes"],
  ])("gives %s and %s equal responsive tracks in safe order", (cancelLabel, confirmLabel) => {
    render(
      <ConfirmationDialog
        open
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        title="Discard?"
        description="Unsaved changes"
        cancelLabel={cancelLabel}
        confirmLabel={confirmLabel}
      />,
    );

    const cancel = screen.getByRole("button", { name: cancelLabel });
    const confirm = screen.getByRole("button", { name: confirmLabel });
    const footer = cancel.closest('[data-slot="dialog-footer"]');
    expect(footer).toHaveClass("grid", "auto-rows-fr", "grid-cols-1", "sm:grid-cols-2");
    expect(footer).toHaveClass("[overflow-wrap:anywhere]");
    expect(cancel.nextElementSibling).toBe(confirm);
    expect(cancel).toHaveFocus();
  });

  it("pressing Escape fires onClose when open=true", () => {
    const onClose = vi.fn();
    const onConfirm = vi.fn();
    render(
      <ConfirmationDialog
        open={true}
        onClose={onClose}
        onConfirm={onConfirm}
        title="Delete item?"
        description="Are you sure?"
      />,
    );

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });

  it("pressing Escape does NOT fire onClose when open=false", () => {
    const onClose = vi.fn();
    const onConfirm = vi.fn();
    render(
      <ConfirmationDialog
        open={false}
        onClose={onClose}
        onConfirm={onConfirm}
        title="Delete item?"
        description="Are you sure?"
      />,
    );

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("clicking the backdrop fires onClose", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onConfirm = vi.fn();
    render(
      <ConfirmationDialog
        open={true}
        onClose={onClose}
        onConfirm={onConfirm}
        title="Delete item?"
        description="Are you sure?"
      />,
    );

    await user.click(dialogOverlay());
    await vi.waitFor(() => {
      expect(onClose).toHaveBeenCalledOnce();
    });
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("clicking inside the alertdialog does not fire onClose", () => {
    const onClose = vi.fn();
    const onConfirm = vi.fn();
    render(
      <ConfirmationDialog
        open={true}
        onClose={onClose}
        onConfirm={onConfirm}
        title="Delete item?"
        description="Are you sure?"
      />,
    );

    fireEvent.click(screen.getByRole("alertdialog"));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("clicking Cancel button fires onClose and not onConfirm", () => {
    const onClose = vi.fn();
    const onConfirm = vi.fn();
    render(
      <ConfirmationDialog
        open={true}
        onClose={onClose}
        onConfirm={onConfirm}
        title="Delete item?"
        description="Are you sure?"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /cancel/i }));
    expect(onClose).toHaveBeenCalledOnce();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("marks confirmation as mutation-required for runtime discovery", () => {
    render(
      <ConfirmationDialog
        open={true}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        title="Fill from Week 32?"
        description="This replaces the current draft."
        confirmLabel="Replace & fill"
      />,
    );

    expect(screen.getByRole("button", { name: "Replace & fill" })).toHaveAttribute(
      "data-interaction-effect",
      "mutation-required",
    );
    expect(screen.getByRole("button", { name: "Cancel" })).not.toHaveAttribute(
      "data-interaction-effect",
    );
  });

  it("on open, document.activeElement is the first button inside the dialog", () => {
    const onClose = vi.fn();
    const onConfirm = vi.fn();
    render(
      <ConfirmationDialog
        open={true}
        onClose={onClose}
        onConfirm={onConfirm}
        title="Delete item?"
        description="Are you sure?"
      />,
    );

    const cancelBtn = screen.getByRole("button", { name: /cancel/i });
    expect(document.activeElement).toBe(cancelBtn);
  });

  it("inner container has role='alertdialog', aria-modal='true', and aria-label equal to title", () => {
    const onClose = vi.fn();
    const onConfirm = vi.fn();
    render(
      <ConfirmationDialog
        open={true}
        onClose={onClose}
        onConfirm={onConfirm}
        title="Publish report"
        description="This will lock all edits."
      />,
    );

    const dialog = screen.getByRole("alertdialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAttribute("aria-label", "Publish report");
  });

  it("connects the alertdialog to its visible description", () => {
    render(
      <ConfirmationDialog
        open={true}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        title="Publish report"
        description="This will lock all edits."
      />,
    );

    const dialog = screen.getByRole("alertdialog");
    const description = screen.getByText("This will lock all edits.");

    expect(description).toHaveAttribute("id");
    expect(dialog).toHaveAttribute("aria-describedby", description.getAttribute("id"));
  });

  it("ignores Escape after the dialog closes", () => {
    const onClose = vi.fn();
    const onConfirm = vi.fn();
    const { rerender } = render(
      <ConfirmationDialog
        open={true}
        onClose={onClose}
        onConfirm={onConfirm}
        title="Delete item?"
        description="Are you sure?"
      />,
    );

    rerender(
      <ConfirmationDialog
        open={false}
        onClose={onClose}
        onConfirm={onConfirm}
        title="Delete item?"
        description="Are you sure?"
      />,
    );

    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("Tab from the last focusable wraps to the first", async () => {
    const user = userEvent.setup();
    render(
      <ConfirmationDialog
        open={true}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        title="Delete item?"
        description="Are you sure?"
      />,
    );

    const cancelBtn = screen.getByRole("button", { name: /cancel/i });
    const confirmBtn = screen.getByRole("button", { name: /confirm/i });
    confirmBtn.focus();
    await user.tab();
    expect(cancelBtn).toHaveFocus();
  });

  it("restores focus to the trigger when the dialog closes", async () => {
    function Harness({ open }: { readonly open: boolean }) {
      return (
        <>
          <button type="button" data-testid="trigger">
            Open
          </button>
          <ConfirmationDialog
            open={open}
            onClose={vi.fn()}
            onConfirm={vi.fn()}
            title="Delete item?"
            description="Are you sure?"
          />
        </>
      );
    }

    const { rerender } = render(<Harness open={false} />);
    const trigger = screen.getByTestId("trigger");
    trigger.focus();
    expect(trigger).toHaveFocus();

    rerender(<Harness open={true} />);
    expect(trigger).not.toHaveFocus();

    rerender(<Harness open={false} />);
    await vi.waitFor(() => {
      expect(trigger).toHaveFocus();
    });
  });

  it("renders rich context and disables both actions while pending", () => {
    render(
      <ConfirmationDialog
        open={true}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        title="Delete period?"
        description={
          <>
            Delete <strong>Week 16</strong> permanently.
          </>
        }
        confirmLabel="Deleting…"
        variant="destructive"
        isPending={true}
      />,
    );

    expect(screen.getByText("Week 16").tagName).toBe("STRONG");
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Deleting…" })).toBeDisabled();
  });

  it("blocks Escape and backdrop dismissal while pending", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onConfirm = vi.fn();
    render(
      <ConfirmationDialog
        open={true}
        onClose={onClose}
        onConfirm={onConfirm}
        title="Delete period?"
        description="Are you sure?"
        isPending={true}
      />,
    );

    fireEvent.keyDown(document, { key: "Escape" });
    await user.click(dialogOverlay());

    expect(onClose).not.toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("keeps focus inside the dialog when the focused action becomes disabled", async () => {
    const user = userEvent.setup();
    const props = {
      open: true,
      onClose: vi.fn(),
      onConfirm: vi.fn(),
      title: "Fill from Week 41?",
      description: "Replace the draft?",
      confirmLabel: "Replace & fill",
    };
    const { rerender } = render(<ConfirmationDialog {...props} />);
    await user.click(screen.getByRole("button", { name: "Replace & fill" }));

    rerender(<ConfirmationDialog {...props} isPending />);

    const dialog = screen.getByRole("alertdialog");
    expect(dialog).toHaveFocus();
    await user.tab();
    expect(dialog).toHaveFocus();
    await user.tab({ shift: true });
    expect(dialog).toHaveFocus();
  });

  it("leaves focus on an enabled control inside the dialog while pending", () => {
    const props = {
      open: true,
      onClose: vi.fn(),
      onConfirm: vi.fn(),
      title: "Delete period?",
      description: "Are you sure?",
      children: <input aria-label="Reason" />,
    };
    const { rerender } = render(<ConfirmationDialog {...props} />);
    const reason = screen.getByRole("textbox", { name: "Reason" });
    reason.focus();

    rerender(<ConfirmationDialog {...props} isPending />);

    expect(reason).toHaveFocus();
  });

  it("shows the pending label instead of the confirm label while pending", () => {
    render(
      <ConfirmationDialog
        open={true}
        onClose={vi.fn()}
        onConfirm={vi.fn()}
        title="Submit?"
        description="Sure?"
        confirmLabel="Submit"
        pendingLabel="Submitting…"
        isPending
      />,
    );
    const button = screen.getByRole("button", { name: /Submitting…/ });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button.querySelector('[data-reserve-label="Submit"]')).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(button.querySelector('[data-reserve-label="Submitting…"]')).toHaveAttribute(
      "aria-hidden",
      "true",
    );
  });
});

it("reserves the offline confirmation label while still online", () => {
  render(
    <ConfirmationDialog
      open
      onClose={vi.fn()}
      onConfirm={vi.fn()}
      title="Save changes?"
      description="Continue?"
      confirmLabel="Save"
      pendingLabel="Saving…"
    />,
  );
  const button = screen.getByRole("button", { name: "Save" });
  expect(button.querySelector('[data-reserve-label="Waiting for connection…"]')).toHaveAttribute(
    "aria-hidden",
    "true",
  );
  expect(button.querySelector('[data-reserve-label="Saving…"]')).toHaveAttribute(
    "aria-hidden",
    "true",
  );
});

function stubConfirmationResize() {
  const observers = new Map<Set<Element>, () => void>();
  vi.stubGlobal(
    "ResizeObserver",
    vi.fn(function (notify: () => void) {
      const targets = new Set<Element>();
      observers.set(targets, notify);
      return {
        observe(element: Element) {
          targets.add(element);
        },
        unobserve(element: Element) {
          targets.delete(element);
        },
        disconnect() {
          targets.clear();
        },
      };
    }),
  );
  return observers;
}

function renderScrollableConfirmation(observers: Map<Set<Element>, () => void>) {
  render(
    <ConfirmationDialog
      open
      title="Submit?"
      description="Review all changes"
      onClose={vi.fn()}
      onConfirm={vi.fn()}
    />,
  );

  const content = screen.getByText("Review all changes").parentElement;
  const body = content?.parentElement;
  if (!content || !body) throw new Error("Missing confirmation body");
  const observer = [...observers].find(([targets]) => targets.has(content) && targets.has(body));
  if (!observer) throw new Error("Confirmation body and content are not observed together");
  return { body, resize: observer[1] };
}

it("adds a named keyboard stop only while the confirmation overflows", async () => {
  const user = userEvent.setup();
  const observers = stubConfirmationResize();
  try {
    const { body, resize } = renderScrollableConfirmation(observers);
    let height = 480;
    Object.defineProperties(body, {
      clientHeight: { value: 240 },
      scrollHeight: { get: () => height },
    });
    act(resize);
    expect(screen.getByRole("region", { name: "Submit?" })).toBe(body);
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    await user.tab({ shift: true });
    expect(body).toHaveFocus();
    await user.tab();

    height = 240;
    act(resize);
    expect(body).not.toHaveAttribute("tabindex");
    expect(body).not.toHaveAttribute("role");
    expect(body).not.toHaveAttribute("aria-label");
    await user.tab({ shift: true });
    expect(screen.getByRole("button", { name: "Confirm" })).toHaveFocus();
  } finally {
    vi.unstubAllGlobals();
  }
});
