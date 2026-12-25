// @vitest-environment jsdom

import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import type { DecisionEntry, RiskEntry, RiskPrefillRequest } from "../../../../../report-sections";
import type { QuickAddItem } from "../../../../../report-sections/client";

const moduleState = vi.hoisted(() => ({
  importStarted: false,
  loaded: false,
  gate: Promise.withResolvers<unknown>(),
}));

vi.mock("../lead-form-dialogs/lead-form-dialogs", async () => {
  moduleState.importStarted = true;
  await moduleState.gate.promise;
  const actual = await vi.importActual<typeof import("../lead-form-dialogs/lead-form-dialogs")>(
    "../lead-form-dialogs/lead-form-dialogs",
  );
  moduleState.loaded = true;
  return actual;
});

interface MockRiskDialogProps {
  readonly open: boolean;
  readonly onCancel: () => void;
}

interface MockDecisionDialogProps {
  readonly open: boolean;
  readonly onCancel: () => void;
}

vi.mock("../../../../../period", () => ({
  DecisionEditDialog: ({ open, onCancel }: MockDecisionDialogProps) =>
    open ? (
      <div role="dialog" aria-label="Decision quick add">
        <button type="button" onClick={onCancel}>
          Cancel mocked decision
        </button>
      </div>
    ) : null,
  RequestReopenDialog: () => null,
}));

vi.mock("../../../../../review", () => ({
  RiskEditDialog: ({ open, onCancel }: MockRiskDialogProps) =>
    open ? (
      <div role="dialog" aria-label="Risk quick add">
        <button type="button" onClick={onCancel}>
          Cancel mocked risk
        </button>
      </div>
    ) : null,
}));

vi.mock("../../../../../report-sections", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../../../report-sections")>();
  return {
    ...actual,
    ItemEditDialog: () => null,
  };
});

vi.mock("../../../../../../shared/ui/dialogs/confirm-delete-dialog", () => ({
  ConfirmDeleteDialog: () => null,
}));
vi.mock("../../../../../../shared/ui/dialogs/confirmation-dialog", () => ({
  ConfirmationDialog: () => null,
}));
vi.mock("../overview-completion-focus/submit-confirm-dialog", () => ({
  SubmitConfirmDialogHost: () => null,
}));

import { buildLeadFormLoadedViewModel } from "../../../../../report-sections";
import { makeDraftMergeSection } from "../../../../../report-sections/model/lead-form/draft/lead-form-draft-merge-test-fixtures";

type LazyDialogs = typeof import("./lead-form-dialogs-lazy").LeadFormDialogsLazy;
type AddButton = typeof import("../lead-form-add-button").LeadFormAddButton;

function Harness({
  Dialogs,
  AddButton,
}: {
  readonly Dialogs: LazyDialogs;
  readonly AddButton: AddButton;
}): ReactNode {
  const section = makeDraftMergeSection();
  const viewModel = buildLeadFormLoadedViewModel({
    active: section,
    draftSection: section,
    serverReadOnly: false,
    canRequestReopen: false,
    publishedLineage: { itemStableIds: [], decisionStableIds: [] },
    history: [],
    crossAuthors: [],
    foreignContent: undefined,
    isEveryone: false,
    visibilityHydrated: true,
    isForeignSlidesDeck: false,
    isSubmitted: false,
    selectedPeriodId: null,
    showArchivePeriods: false,
  });
  const [risksAddSignal, setRisksAddSignal] = useState(0);
  const [decisionsAddSignal, setDecisionsAddSignal] = useState(0);
  const quickAdd = {
    quickAddItem: null as QuickAddItem | null,
    onQuickAddSave: vi.fn(),
    onQuickAddCancel: vi.fn(),
    risksAddSignal,
    decisionsAddSignal,
    riskPrefill: null as RiskPrefillRequest | null,
    onRisksChange: vi.fn<(next: readonly RiskEntry[]) => void>(),
    onDecisionsChange: vi.fn<(next: readonly DecisionEntry[]) => void>(),
  };
  return (
    <>
      <AddButton
        onClick={() => {
          setRisksAddSignal((value) => value + 1);
        }}
      >
        Add risk button
      </AddButton>
      <AddButton
        onClick={() => {
          setDecisionsAddSignal((value) => value + 1);
        }}
      >
        Add decision button
      </AddButton>
      <Dialogs
        viewModel={viewModel}
        quickAdd={quickAdd}
        writeActions={{
          showSubmitConfirm: false,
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
        }}
        unsetOwnStageCount={0}
        draftSection={section}
        isSlidesMode
      />
    </>
  );
}

describe("lazy lead form dialogs early click", () => {
  it("opens the first risk and decision clicks after a delayed chunk load", async () => {
    vi.resetModules();
    const [lazyModule, buttonModule] = await Promise.all([
      import("./lead-form-dialogs-lazy"),
      import("../lead-form-add-button"),
    ]);
    render(
      <Harness
        Dialogs={lazyModule.LeadFormDialogsLazy}
        AddButton={buttonModule.LeadFormAddButton}
      />,
    );
    expect(moduleState.importStarted).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Add risk button" }));
    fireEvent.click(screen.getByRole("button", { name: "Add decision button" }));
    await waitFor(() => {
      expect(moduleState.importStarted).toBe(true);
    });
    expect(screen.queryByRole("dialog", { name: "Risk quick add" })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Decision quick add" })).not.toBeInTheDocument();

    await act(async () => {
      moduleState.gate.resolve(undefined);
      await Promise.resolve();
    });
    expect(await screen.findByRole("dialog", { name: "Risk quick add" })).toBeInTheDocument();
    expect(await screen.findByRole("dialog", { name: "Decision quick add" })).toBeInTheDocument();
  });
});
