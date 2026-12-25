import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { PointerEventsCheckLevel } from "@testing-library/user-event";
import { Toaster } from "@weeklyreport/ui/components/ui/sheet/sonner";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { describe, expect, it, vi } from "vitest";

import { expectDefined } from "../../../test-utils/expect-defined";
import { ConfirmationDialog } from "./confirmation-dialog";
import { PortalTargetProvider } from "./document-body-portal";
import { FormDialog } from "./form-dialog";
import { useDiscardGuard } from "./use-discard-guard";

function FocusedField() {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return <input ref={ref} aria-label="Self-focused" />;
}

interface EditorProps {
  readonly pending?: boolean | undefined;
  readonly selfFocus?: boolean | undefined;
  readonly onClose: () => void;
  readonly onSave?: (() => void) | undefined;
}

function Editor({ pending, selfFocus = false, onClose, onSave }: EditorProps) {
  const [text, setText] = useState("");
  const { requestClose, discardDialog } = useDiscardGuard(text !== "", onClose, pending);
  return (
    <>
      <FormDialog
        title="Editor"
        pending={pending}
        overlayTestId="editor-overlay"
        onRequestClose={requestClose}
        onSubmitShortcut={onSave}
        footer={
          <div>
            <button type="button" onClick={requestClose}>
              Cancel
            </button>
            <button type="button">Save</button>
          </div>
        }
      >
        {selfFocus ? <FocusedField /> : null}
        <input
          aria-label="Text"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
          }}
        />
      </FormDialog>
      {discardDialog}
    </>
  );
}

function Page({ selfFocus }: { readonly selfFocus?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
        }}
      >
        Open
      </button>
      {open ? (
        <Editor
          selfFocus={selfFocus}
          onClose={() => {
            setOpen(false);
          }}
        />
      ) : null}
    </>
  );
}

const editor = () => screen.queryByRole("dialog", { name: "Editor" });

describe("FormDialog dismissal", () => {
  it.each(["Escape", "backdrop", "Cancel", "Close"] as const)(
    "closes an untouched form at once with %s and returns focus to the opener",
    async (way) => {
      const user = userEvent.setup();
      render(<Page />);
      const opener = screen.getByRole("button", { name: "Open" });
      await user.click(opener);
      expect(screen.getByLabelText("Text")).toHaveFocus();

      if (way === "Escape") await user.keyboard("{Escape}");
      else if (way === "backdrop") await user.click(screen.getByTestId("editor-overlay"));
      else await user.click(screen.getByRole("button", { name: way }));

      await waitFor(() => {
        expect(editor()).not.toBeInTheDocument();
      });
      await waitFor(() => {
        expect(opener).toHaveFocus();
      });
    },
  );

  it("returns focus to the opener when a field focused itself on mount", async () => {
    const user = userEvent.setup();
    render(<Page selfFocus />);
    const opener = screen.getByRole("button", { name: "Open" });
    await user.click(opener);
    expect(screen.getByLabelText("Self-focused")).toHaveFocus();

    await user.keyboard("{Escape}");

    await waitFor(() => {
      expect(opener).toHaveFocus();
    });
  });

  it.each(["Escape", "backdrop", "Cancel", "Close"] as const)(
    "asks before %s drops typed text and keeps it",
    async (way) => {
      const user = userEvent.setup();
      render(<Page />);
      await user.click(screen.getByRole("button", { name: "Open" }));
      await user.type(screen.getByLabelText("Text"), "draft");

      if (way === "Escape") await user.keyboard("{Escape}");
      else if (way === "backdrop") await user.click(screen.getByTestId("editor-overlay"));
      else await user.click(screen.getByRole("button", { name: way }));
      await user.click(screen.getByRole("button", { name: "Keep editing" }));

      expect(editor()).toBeVisible();
      expect(screen.getByLabelText("Text")).toHaveValue("draft");
    },
  );

  it("does not close when the panel itself is pressed", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Editor onClose={onClose} />);
    await user.click(screen.getByRole("dialog", { name: "Editor" }));
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("FormDialog while a save is running", () => {
  it("locks fields and every way out, keeps focus inside and resumes", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onSave = vi.fn();
    const { rerender } = render(<Editor pending={false} onClose={onClose} onSave={onSave} />);
    const dialog = screen.getByRole("dialog", { name: "Editor" });
    act(() => {
      screen.getByRole("button", { name: "Save" }).focus();
    });
    rerender(<Editor pending onClose={onClose} onSave={onSave} />);

    expect(dialog).toHaveAttribute("aria-busy", "true");
    expect(dialog).toHaveFocus();
    expect(screen.getByLabelText("Text")).toBeDisabled();
    await user.tab();
    expect(dialog).toHaveFocus();
    await user.tab({ shift: true });
    expect(dialog).toHaveFocus();
    await user.keyboard("{Escape}");
    await user.click(screen.getByTestId("editor-overlay"));
    fireEvent.keyDown(dialog, { key: "Enter", ctrlKey: true });
    expect(onClose).not.toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();

    rerender(<Editor pending={false} onClose={onClose} onSave={onSave} />);
    await user.tab();
    expect(screen.getByLabelText("Text")).toHaveFocus();
  });
});

describe("FormDialog keyboard and layout", () => {
  it("wraps Tab at both ends", async () => {
    const user = userEvent.setup();
    render(<Editor onClose={vi.fn()} />);
    expect(screen.getByLabelText("Text")).toHaveFocus();

    await user.tab({ shift: true });
    expect(screen.getByRole("button", { name: "Close" })).toHaveFocus();
    await user.tab();
    expect(screen.getByLabelText("Text")).toHaveFocus();
  });

  it.each(["ctrlKey", "metaKey"] as const)("submits on %s+Enter from a field", (modifier) => {
    const onSave = vi.fn();
    render(<Editor onClose={vi.fn()} onSave={onSave} />);
    fireEvent.keyDown(screen.getByLabelText("Text"), { key: "Enter" });
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByLabelText("Text"), { key: "Enter", [modifier]: true });
    expect(onSave).toHaveBeenCalledOnce();
  });

  it("scrolls the fields between the title and the actions", () => {
    render(<Editor onClose={vi.fn()} />);
    const body = screen.getByLabelText("Text").closest('[data-slot="dialog-body"]');
    expect(body).toHaveClass("overflow-y-auto", "min-h-32");
    const save = screen.getByRole("button", { name: "Save" });
    expect(body).not.toContainElement(save);
    // The panel itself scrolls when the body has no room; the actions stay in view.
    expect(save.closest(".sticky")).toHaveClass("bottom-0", "bg-popover");
    expect(screen.getByRole("dialog")).toHaveClass("max-h-[calc(100dvh-2rem)]", "overflow-y-auto");
  });

  it("waits for the fullscreen root and opens the discard question inside it", async () => {
    const user = userEvent.setup();
    const root = document.createElement("div");
    document.body.append(root);
    const { rerender } = render(
      <PortalTargetProvider target={null}>
        <Editor onClose={vi.fn()} />
      </PortalTargetProvider>,
    );
    expect(editor()).not.toBeInTheDocument();

    rerender(
      <PortalTargetProvider target={root}>
        <Editor onClose={vi.fn()} />
      </PortalTargetProvider>,
    );
    expect(root).toContainElement(editor());
    await user.type(screen.getByLabelText("Text"), "draft");
    await user.keyboard("{Escape}");
    expect(root).toContainElement(screen.getByRole("alertdialog"));
    root.remove();
  });
});

function ReplacingPage({ replacement }: { readonly replacement: "editor" | "question" }) {
  const [step, setStep] = useState(0);
  const close = () => {
    setStep(0);
  };
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setStep(1);
        }}
      >
        Open
      </button>
      {step > 0 && (replacement === "editor" || step === 1) ? (
        <FormDialog
          key={step}
          title="Editor"
          onRequestClose={close}
          footer={
            <button
              type="button"
              onClick={() => {
                setStep(step + 1);
              }}
            >
              Next
            </button>
          }
        >
          <input aria-label="Text" />
        </FormDialog>
      ) : null}
      <ConfirmationDialog
        open={replacement === "question" && step > 1}
        title="Question"
        description="Sure?"
        onClose={close}
        onConfirm={close}
      />
    </>
  );
}

// The replaced window restores focus in a later task, so let that task run.
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));

describe("FormDialog replaced by another window", () => {
  it("keeps focus in the next editor and returns it to the first opener", async () => {
    const user = userEvent.setup();
    render(<ReplacingPage replacement="editor" />);
    const opener = screen.getByRole("button", { name: "Open" });
    await user.click(opener);
    await user.click(screen.getByRole("button", { name: "Next" }));
    await settle();
    await user.click(screen.getByRole("button", { name: "Next" }));
    await settle();

    expect(screen.getByLabelText("Text")).toHaveFocus();
    await user.keyboard("typed");
    expect(screen.getByLabelText("Text")).toHaveValue("typed");

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(opener).toHaveFocus();
    });
  });

  it("returns focus to the opener after the question that took its place", async () => {
    const user = userEvent.setup();
    render(<ReplacingPage replacement="question" />);
    const opener = screen.getByRole("button", { name: "Open" });
    await user.click(opener);
    await user.click(screen.getByRole("button", { name: "Next" }));
    await settle();
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => {
      expect(opener).toHaveFocus();
    });
  });
});

describe("FormDialog under a question", () => {
  it("lets Escape close only the question and keeps the page locked until the end", async () => {
    const user = userEvent.setup();
    render(<Page />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    expect(document.body).toHaveAttribute("data-scroll-locked");
    await user.type(screen.getByLabelText("Text"), "draft");
    await user.keyboard("{Escape}");
    expect(screen.getByRole("alertdialog")).toBeVisible();

    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
    expect(editor()).toBeVisible();
    expect(screen.getByLabelText("Text")).toHaveValue("draft");
    expect(document.body).toHaveAttribute("data-scroll-locked");

    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Discard" }));
    await waitFor(() => {
      expect(editor()).not.toBeInTheDocument();
    });
    expect(document.body).not.toHaveAttribute("data-scroll-locked");
  });

  it("lets the user close a notice that lies over the form", async () => {
    // jsdom loads no stylesheet, so it cannot see that a visible notice takes presses.
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    render(
      <>
        <Page />
        <Toaster />
      </>,
    );
    await user.click(screen.getByRole("button", { name: "Open" }));
    await user.type(screen.getByLabelText("Text"), "draft");
    act(() => {
      toast.error("Save failed");
    });
    const notice = expectDefined((await screen.findByText("Save failed")).closest("li"));
    await user.click(await within(notice).findByRole("button", { hidden: true }));

    await waitFor(() => {
      expect(screen.queryByText("Save failed")).not.toBeInTheDocument();
    });
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(editor()).toBeVisible();
    expect(screen.getByLabelText("Text")).toHaveValue("draft");
  });

  it("keeps the form and its text when a message above the page is pressed", async () => {
    const user = userEvent.setup({ pointerEventsCheck: PointerEventsCheckLevel.Never });
    const onContinue = vi.fn();
    render(
      <>
        <Page />
        <div role="status" aria-live="polite" data-notice="">
          <button type="button" onClick={onContinue}>
            Continue
          </button>
        </div>
      </>,
    );
    await user.click(screen.getByRole("button", { name: "Open" }));
    await user.type(screen.getByLabelText("Text"), "draft");

    // Found by its role: the open form must not hide the message from a screen reader.
    await user.click(screen.getByRole("button", { name: "Continue" }));

    expect(onContinue).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(editor()).toBeVisible();
    expect(screen.getByLabelText("Text")).toHaveValue("draft");
  });

  it("does not move focus when the open form renders again", () => {
    const { rerender } = render(<Editor onClose={vi.fn()} />);
    const save = screen.getByRole("button", { name: "Save" });
    act(() => {
      save.focus();
    });
    rerender(<Editor onClose={vi.fn()} />);
    expect(save).toHaveFocus();
  });
});
