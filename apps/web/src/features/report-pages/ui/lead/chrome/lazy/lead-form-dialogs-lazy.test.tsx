// @vitest-environment jsdom

import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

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

interface MockItemDialogProps {
  readonly open: boolean;
  readonly week: "current" | "next";
}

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
    ItemEditDialog: ({ open, week }: MockItemDialogProps) =>
      open ? <div role="dialog" aria-label={`${week} Item quick add`} /> : null,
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
import type { LeadFormAddButton } from "../lead-form-add-button";
import type {
  LeadFormDialogsQuickAdd,
  LeadFormDialogsWriteActions,
} from "../lead-form-dialogs/lead-form-dialogs";
import type { LeadFormDialogsLazy } from "./lead-form-dialogs-lazy";

const writeActions: LeadFormDialogsWriteActions = {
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
};

type LazyDialogs = typeof LeadFormDialogsLazy;
type AddButton = typeof LeadFormAddButton;

interface Loaded {
  readonly Dialogs: LazyDialogs;
  readonly AddButton: AddButton;
}

async function loadComponents(): Promise<Loaded> {
  vi.resetModules();
  const [lazyModule, buttonModule] = await Promise.all([
    import("./lead-form-dialogs-lazy"),
    import("../lead-form-add-button"),
  ]);
  return {
    Dialogs: lazyModule.LeadFormDialogsLazy,
    AddButton: buttonModule.LeadFormAddButton,
  };
}

function Harness({ Dialogs, AddButton }: Loaded): ReactNode {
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
  const [quickAddItem, setQuickAddItem] = useState<QuickAddItem | null>(null);
  const [riskPrefill, setRiskPrefill] = useState<RiskPrefillRequest | null>(null);
  const quickAdd: LeadFormDialogsQuickAdd = {
    quickAddItem,
    onQuickAddSave: vi.fn(),
    onQuickAddCancel: () => {
      setQuickAddItem(null);
    },
    risksAddSignal,
    decisionsAddSignal,
    riskPrefill,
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
      <AddButton
        onClick={() => {
          setRiskPrefill({ signal: 1, productId: "", stageNames: [], severity: "blocked" });
        }}
      >
        Add prefill button
      </AddButton>
      <button
        type="button"
        onClick={() => {
          setQuickAddItem({ week: "current", seq: 1 });
        }}
      >
        Add item button
      </button>
      <Dialogs
        viewModel={viewModel}
        quickAdd={quickAdd}
        writeActions={writeActions}
        unsetOwnStageCount={0}
        draftSection={section}
        isSlidesMode
      />
    </>
  );
}

async function releaseChunk(): Promise<void> {
  await act(async () => {
    moduleState.gate.resolve(undefined);
    await Promise.resolve();
  });
}

beforeEach(() => {
  moduleState.importStarted = false;
  moduleState.loaded = false;
  moduleState.gate = Promise.withResolvers<unknown>();
});

describe("lazy lead form dialogs", () => {
  it("does not load the dialog chunk with the page and loads it on hover", async () => {
    const components = await loadComponents();
    render(<Harness {...components} />);
    expect(moduleState.importStarted).toBe(false);

    fireEvent.pointerEnter(screen.getByRole("button", { name: "Add risk button" }));
    await waitFor(() => {
      expect(moduleState.importStarted).toBe(true);
    });
    await releaseChunk();
    await waitFor(() => {
      expect(moduleState.loaded).toBe(true);
    });
  });
});
