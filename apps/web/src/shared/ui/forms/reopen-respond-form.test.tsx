import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { ReopenRespondForm } from "./reopen-respond-form";

function renderForm(pendingDecision?: "approved" | "rejected") {
  const actions = {
    onNoteChange: vi.fn(),
    onCancel: vi.fn(),
    onReject: vi.fn(),
    onApprove: vi.fn(),
  };

  render(
    <ReopenRespondForm
      requestId="request-1"
      note=""
      isPending={pendingDecision !== undefined}
      pendingDecision={pendingDecision}
      {...actions}
    />,
  );

  return actions;
}

describe("ReopenRespondForm", () => {
  it("routes note and decision actions through the shared form", () => {
    const actions = renderForm();

    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "Ready" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));

    expect(actions.onNoteChange).toHaveBeenCalledWith("Ready");
    expect(actions.onReject).toHaveBeenCalledOnce();
    expect(screen.getByRole("textbox")).toHaveAttribute("maxLength", "500");
  });

  it("marks decision buttons as mutating while keeping cancel client-only", () => {
    renderForm();

    expect(screen.getByRole("button", { name: "Reject" })).toHaveAttribute(
      "data-interaction-effect",
      "mutation-required",
    );
    expect(screen.getByRole("button", { name: "Approve" })).toHaveAttribute(
      "data-interaction-effect",
      "mutation-required",
    );
    expect(screen.getByRole("button", { name: "Cancel" })).not.toHaveAttribute(
      "data-interaction-effect",
    );
  });

  it("gives every action the mobile touch-target minimum", () => {
    renderForm();

    for (const name of ["Cancel", "Reject", "Approve"]) {
      expect(screen.getByRole("button", { name })).toHaveClass("max-md:min-h-(--touch-target-min)");
    }
  });

  it.each([
    ["approved", "Reject"],
    ["rejected", "Approve"],
  ] as const)("marks only the pending %s action as saving", (decision, other) => {
    renderForm(decision);

    expect(screen.getByRole("button", { name: "Saving…" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.getByRole("button", { name: "Saving…" })).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("button", { name: other })).toBeDisabled();
  });

  it.each(["approved", "rejected"] as const)(
    "explains a pending %s decision that waits for the connection",
    (decision) => {
      onTestFinished(() => {
        onlineManager.setOnline(true);
      });
      renderForm(decision);
      act(() => {
        onlineManager.setOnline(false);
      });

      expect(screen.getByRole("status")).toHaveTextContent(
        "No connection. The action will run when the connection returns and can no longer be cancelled here.",
      );
      const waiting = screen.getByRole("button", { name: "Waiting for connection…" });
      expect(waiting).toHaveAttribute("aria-busy", "true");
    },
  );
});
