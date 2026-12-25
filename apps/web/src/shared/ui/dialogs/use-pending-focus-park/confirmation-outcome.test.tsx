// Both shared dialogs report the outcome of their action in the same way
// (openspec: shared-confirm-delete-dialog).
import { onlineManager } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { ConfirmDeleteDialog } from "../confirm-delete-dialog";
import { ConfirmationDialog } from "../confirmation-dialog";

interface Phase {
  readonly isPending?: boolean;
  readonly failure?: string;
}

const onConfirm = vi.fn();
const onClose = vi.fn();

const dialogs = [
  [
    "ConfirmationDialog",
    ({ isPending = false, failure }: Phase) => (
      <ConfirmationDialog
        open
        title="Archive?"
        description="It can be restored."
        confirmLabel="Archive"
        pendingLabel="Archiving…"
        isPending={isPending}
        failure={failure}
        onConfirm={onConfirm}
        onClose={onClose}
      />
    ),
  ],
  [
    "ConfirmDeleteDialog",
    ({ isPending = false, failure }: Phase) => (
      <ConfirmDeleteDialog
        open
        title="Archive?"
        preview="Week 16"
        confirmLabel="Archive"
        pendingLabel="Archiving…"
        isPending={isPending}
        failure={failure}
        onConfirm={onConfirm}
        onCancel={onClose}
      />
    ),
  ],
] as const;

// Table-driven case: the callback arguments follow the case-tuple positions.
describe.each(dialogs)("%s outcome", (_name, dialog) => {
  it("shows a failure inside with Retry and an available Cancel", async () => {
    onConfirm.mockClear();
    const { rerender } = render(dialog({}));
    await userEvent.click(screen.getByRole("button", { name: "Archive" }));
    rerender(dialog({ isPending: true }));
    expect(screen.getByRole("status")).toHaveTextContent("Archiving…");
    rerender(dialog({ failure: "Period is not published" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Period is not published");
    expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onConfirm).toHaveBeenCalledTimes(2);

    rerender(dialog({ isPending: true }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("explains a request that waits for the connection", () => {
    onTestFinished(() => {
      onlineManager.setOnline(true);
    });
    render(dialog({ isPending: true }));
    act(() => {
      onlineManager.setOnline(false);
    });

    expect(screen.getByRole("status")).toHaveTextContent(
      "No connection. The action will run when the connection returns and can no longer be cancelled here.",
    );
    expect(screen.getByRole("button", { name: "Waiting for connection…" })).toBeDisabled();

    act(() => {
      onlineManager.setOnline(true);
    });
    expect(screen.getByRole("status")).toHaveTextContent("Archiving…");
  });

  it("says nothing about the connection before the action is confirmed", () => {
    onTestFinished(() => {
      onlineManager.setOnline(true);
    });
    onlineManager.setOnline(false);
    render(dialog({}));

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
