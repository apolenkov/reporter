import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MAX_REOPEN_REASON_LENGTH } from "@weeklyreport/shared";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { z } from "zod";

import { dialogOverlay } from "../../../../test-utils/dialog-overlay";
import { RequestReopenDialog } from "./request-reopen-dialog";

function renderDialog(props?: Partial<React.ComponentProps<typeof RequestReopenDialog>>) {
  return render(
    <RequestReopenDialog open={true} onConfirm={vi.fn()} onCancel={vi.fn()} {...props} />,
  );
}

describe("RequestReopenDialog — a11y regression", () => {
  it("calls onCancel when Escape is pressed on the backdrop div", () => {
    const onCancel = vi.fn();
    renderDialog({ onCancel });

    const backdrop = dialogOverlay();
    fireEvent.keyDown(backdrop, { key: "Escape" });

    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("calls onCancel when the Cancel button is clicked", () => {
    const onCancel = vi.fn();
    renderDialog({ onCancel });

    fireEvent.click(screen.getByRole("button", { name: /cancel/i }));

    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("opens as a modal window named by its title", () => {
    renderDialog();

    expect(screen.getByRole("dialog", { name: /reopen/i })).toHaveAttribute("aria-modal", "true");
  });

  it("does NOT call onCancel when clicking inside the inner dialog div (stopPropagation)", () => {
    const onCancel = vi.fn();
    renderDialog({ onCancel });

    fireEvent.click(screen.getByRole("dialog"));

    expect(onCancel).not.toHaveBeenCalled();
  });

  it("calls onCancel when Escape is pressed while focus is on the textarea (event bubbles to backdrop)", () => {
    const onCancel = vi.fn();
    renderDialog({ onCancel });

    const textarea = screen.getByRole("textbox");
    fireEvent.keyDown(textarea, { key: "Escape" });

    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("calls onCancel when the backdrop itself is clicked (positive polarity for stopPropagation test)", async () => {
    const onCancel = vi.fn();
    renderDialog({ onCancel });

    const backdrop = dialogOverlay();
    await userEvent.click(backdrop);

    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("keeps the dialog viewport-bounded with actions outside the scrolling body", () => {
    renderDialog();

    const dialog = screen.getByRole("dialog");
    const body = dialog.querySelector('[data-slot="dialog-body"]');
    expect(dialog).toHaveClass("max-h-[calc(100dvh-2rem)]");
    expect(body).toHaveClass("overflow-y-auto");
    expect(body).not.toContainElement(screen.getByRole("button", { name: /cancel/i }));
    expect(dialog).toContainElement(screen.getByRole("button", { name: /cancel/i }));
  });

  it("autofocuses the textarea when the dialog opens", async () => {
    renderDialog();

    // Focus is deferred via requestAnimationFrame; wait for it to settle.
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole("textbox"));
    });
  });

  it("disables the reason textarea while the request is pending so it cannot diverge from the submitted value", () => {
    renderDialog({ pending: true });

    expect(screen.getByRole("textbox")).toBeDisabled();
  });

  it("keeps the reason textarea editable when not pending", () => {
    renderDialog();

    expect(screen.getByRole("textbox")).not.toBeDisabled();
  });

  it("announces the pending send through a live status and marks the dialog busy", () => {
    renderDialog({ pending: true });

    expect(screen.getByRole("dialog")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("button", { name: "Sending…" })).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("status")).toHaveTextContent("Sending…");
  });

  it("does not mark the dialog busy when the request is not pending", () => {
    renderDialog();

    expect(screen.getByRole("dialog")).not.toHaveAttribute("aria-busy");
  });

  it("surfaces a failed send through an alert", () => {
    renderDialog({ error: "Could not reach Head. Try again." });

    expect(screen.getByRole("alert")).toHaveTextContent("Could not reach Head. Try again.");
  });

  it("blocks keyboard submit and dismissal while the request is pending", async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    renderDialog({ pending: true, onConfirm, onCancel });

    const textarea = screen.getByRole("textbox");
    fireEvent.change(textarea, { target: { value: "need another pass" } });

    fireEvent.keyDown(textarea, { key: "Enter", metaKey: true });
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.keyDown(document, { key: "Escape" });
    await userEvent.click(dialogOverlay());
    expect(onCancel).not.toHaveBeenCalled();

    expect(screen.getByRole("button", { name: "Sending…" })).toBeDisabled();
  });
});

describe("RequestReopenDialog — lost connection", () => {
  it("says that the request waits for the connection only while one is being sent", () => {
    onTestFinished(() => {
      onlineManager.setOnline(true);
    });
    const props = { onConfirm: vi.fn(), onCancel: vi.fn() };
    const { rerender } = render(<RequestReopenDialog open {...props} />);
    act(() => {
      onlineManager.setOnline(false);
    });
    expect(screen.queryByText(/No connection/u)).not.toBeInTheDocument();

    rerender(<RequestReopenDialog open pending {...props} />);
    expect(screen.getByText(/No connection/u)).toHaveAttribute("role", "status");
    act(() => {
      onlineManager.setOnline(true);
    });
    expect(screen.queryByText(/No connection/u)).not.toBeInTheDocument();
  });
});

describe("RequestReopenDialog — failed submit", () => {
  it("returns focus to the reason field once sending ends with an error", () => {
    const props = { onConfirm: vi.fn(), onCancel: vi.fn() };
    const { rerender } = render(<RequestReopenDialog open pending {...props} />);
    // The field is disabled while pending, so it cannot hold focus.
    expect(screen.getByLabelText(/Reason/)).toBeDisabled();
    rerender(<RequestReopenDialog open error="Could not send the request." {...props} />);
    expect(screen.getByLabelText(/Reason/)).toHaveFocus();
  });
});

describe("RequestReopenDialog — existing reason boundary", () => {
  it.each([
    ["padded ASCII", `hello${" ".repeat(500)}`, "hello"],
    ["padded non-BMP", "😀".repeat(500) + " ".repeat(500), "😀".repeat(500)],
    ["only whitespace", " ".repeat(501), undefined],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ] as const)("limits and submits the normalized payload for %s", async (_label, raw, payload) => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    renderDialog({ onConfirm });
    const field = screen.getByRole("textbox", { name: /Reason/ });
    await user.click(field);
    await user.paste(raw);
    expect(field).toHaveValue(raw);
    expect(
      screen.getByText(
        `${Array.from(payload ?? "").length} / ${MAX_REOPEN_REASON_LENGTH} characters`,
      ),
    ).toBeInTheDocument();
    expect(field).toHaveAttribute("aria-invalid", "false");
    expect(screen.getByRole("button", { name: "Send request" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Send request" }));
    expect(onConfirm).toHaveBeenCalledExactlyOnceWith(payload);
  });

  it.each([
    ["non-BMP boundary", "😀".repeat(500), true],
    ["non-BMP overflow", "😀".repeat(501), false],
    ["ASCII boundary", "A".repeat(500), true],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ] as const)("uses the router text metric for %s", async (_name, reason, accepted) => {
    const user = userEvent.setup();
    // The current requestReopen router uses this max with no extra text policy.
    expect(z.string().max(MAX_REOPEN_REASON_LENGTH).safeParse(reason).success).toBe(accepted);
    const onConfirm = vi.fn<(value: string | undefined) => void>();
    renderDialog({ onConfirm });
    const field = screen.getByRole("textbox", { name: /Reason/ });
    await user.click(field);
    await user.paste(reason);
    const send = screen.getByRole("button", { name: "Send request" });
    expect(field).toHaveValue(reason);
    if (accepted) {
      expect(send).toBeEnabled();
      await user.click(send);
      expect(onConfirm).toHaveBeenCalledExactlyOnceWith(reason);
    } else {
      expect(send).toBeDisabled();
      await user.keyboard("{Control>}{Enter}{/Control}");
      expect(onConfirm).not.toHaveBeenCalled();
      expect(field).toHaveValue(reason);
    }
  });
});
