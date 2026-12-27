// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { LeadFormLoadedViewModel } from "../../../../../report-sections";
import { SubmitConfirmDialogHost } from "./submit-confirm-dialog";

function viewModel(): LeadFormLoadedViewModel {
  return {
    ownCurrentWeekItems: [],
    ownNextWeekItems: [],
    ownRisks: [],
    ownDecisions: [],
  } as unknown as LeadFormLoadedViewModel;
}

function writeActions(showSubmitConfirm = true) {
  return {
    showSubmitConfirm,
    cancelSubmit: vi.fn(),
    handleConfirmSubmit: vi.fn(),
    submitPending: false,
    showReopenDialog: false,
    reopenPending: false,
    reopenError: null,
    handleRequestReopen: vi.fn(),
    closeReopenDialog: vi.fn(),
    showRevokeDialog: false,
    revokePending: false,
    revokeFailure: null,
    confirmRevoke: vi.fn(),
    cancelRevoke: vi.fn(),
    pendingFillFrom: false,
    fillFromPending: false,
    confirmPendingFillFrom: vi.fn(),
    cancelPendingFillFrom: vi.fn(),
  };
}

describe("SubmitConfirmDialog", () => {
  it.each(["Payments", "Hiring"])("says that %s will be on track and submits at once", (label) => {
    render(
      <SubmitConfirmDialogHost
        viewModel={viewModel()}
        writeActions={writeActions()}
        unsetOwnStageCount={1}
        promotions={[{ id: "product:p1", kind: "product", label }]}
      />,
    );
    const dialog = screen.getByRole("alertdialog", { name: "Confirm submission" });
    expect(within(dialog).getByText(label)).toBeVisible();
    expect(within(dialog).getByRole("button", { name: "Submit and mark On Track" })).toBeEnabled();
    // The risks set the status, so there is nothing to choose by hand first.
    expect(within(dialog).queryByRole("button", { name: "Set statuses first" })).toBeNull();
  });
});
