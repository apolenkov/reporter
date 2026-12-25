// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
  it("prioritizes setting unset product statuses, names the product and focuses it", async () => {
    render(
      <SubmitConfirmDialogHost
        viewModel={viewModel()}
        writeActions={writeActions()}
        unsetOwnStageCount={1}
        promotions={[{ id: "product:p1", kind: "product", label: "Payments" }]}
      />,
    );
    const dialog = screen.getByRole("alertdialog", { name: "Confirm submission" });
    const setStatuses = within(dialog).getByRole("button", { name: "Set statuses first" });
    const submitAsOnTrack = within(dialog).getByRole("button", {
      name: "Submit and mark On Track",
    });
    expect(within(dialog).getByText("Payments")).toBeVisible();
    expect(setStatuses).toHaveClass("bg-brand-accent");
    expect(submitAsOnTrack).not.toHaveClass("bg-brand-accent");
    await waitFor(() => {
      expect(setStatuses).toHaveFocus();
    });
  });

  it("also prioritizes setting statuses when only activity statuses are unset", async () => {
    render(
      <SubmitConfirmDialogHost
        viewModel={viewModel()}
        writeActions={writeActions()}
        unsetOwnStageCount={0}
        promotions={[{ id: "activity:a1", kind: "activity", label: "Hiring" }]}
      />,
    );
    const dialog = screen.getByRole("alertdialog", { name: "Confirm submission" });
    const setStatuses = within(dialog).getByRole("button", { name: "Set statuses first" });
    const submitAsOnTrack = within(dialog).getByRole("button", {
      name: "Submit and mark On Track",
    });
    expect(within(dialog).getByText("Hiring")).toBeVisible();
    expect(setStatuses).toHaveClass("bg-brand-accent");
    expect(submitAsOnTrack).not.toHaveClass("bg-brand-accent");
    await waitFor(() => {
      expect(setStatuses).toHaveFocus();
    });
  });

  it("also prioritizes setting statuses when only own stages are unset", async () => {
    render(
      <>
        <details id="overview-status-editor">
          <summary>Set statuses</summary>
        </details>
        <SubmitConfirmDialogHost
          viewModel={viewModel()}
          writeActions={writeActions()}
          unsetOwnStageCount={1}
          promotions={[{ id: "stage:p1:s1", kind: "stage", label: "Payments / Development" }]}
        />
      </>,
    );
    const dialog = screen.getByRole("alertdialog", { name: "Confirm submission" });
    const setStatuses = within(dialog).getByRole("button", { name: "Set statuses first" });
    const submitAsOnTrack = within(dialog).getByRole("button", {
      name: "Submit and mark On Track",
    });
    expect(within(dialog).getByText("Payments / Development")).toBeVisible();
    expect(setStatuses).toHaveClass("bg-brand-accent");
    expect(submitAsOnTrack).not.toHaveClass("bg-brand-accent");
    await waitFor(() => {
      expect(setStatuses).toHaveFocus();
    });

    // The stage pipeline sits in the status editor, so the same button reaches stages.
    fireEvent.click(setStatuses);
    expect(document.getElementById("overview-status-editor")).toHaveAttribute("open");
  });
});
