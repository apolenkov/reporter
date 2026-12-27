import {
  createItemEditDraftStore,
  type DraftPatch,
  type ItemEditDraftStore,
  type KanbanItem,
  ownedStagesForProject,
  type StatusOverviewCreateTarget,
  type StatusOverviewEditTarget,
} from "../../../../../report-sections";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;

interface OverviewComposerState {
  readonly surface?: "record";
  readonly detailsOpen?: boolean;
  readonly detailsBaseline?:
    | {
        readonly week: "current" | "next";
        readonly fields: ReturnType<ItemEditDraftStore["getSnapshot"]>;
        readonly statusChosen: boolean;
      }
    | undefined;
  /** The week and fields a record's window opened with: closing it asks after any change. */
  readonly openedWith?: {
    readonly week: "current" | "next";
    readonly fields: ReturnType<ItemEditDraftStore["getSnapshot"]>;
  };
  readonly generation: string | null;
  readonly stableId: string | null;
  readonly week: "current" | "next";
  readonly draftStore: ItemEditDraftStore;
  readonly editorAtOpen: ReadyEditor;
  readonly submission: OverviewItemSubmission | null;
  // Advances when Save and add another resets the composer. The editor keys on
  // it so it remounts with the fresh draft store instead of keeping the saved
  // row's text and losing the focus-on-mount behaviour.
  readonly seq: number;
}

interface OverviewItemSubmission {
  readonly attempt: number;
  readonly token: string;
  readonly receiptScope: string;
  readonly discard?:
    | {
        readonly token: string;
        readonly armed: boolean;
        readonly failed: boolean;
        readonly retried?: boolean | undefined;
      }
    | undefined;
  readonly item: KanbanItem;
  readonly inputSnapshot: ReturnType<ItemEditDraftStore["getSnapshot"]>;
  readonly lastSavedAtBefore: Date | null;
  readonly draftVersionBefore: number;
  readonly saveReceiptSequenceBefore: number;
  readonly saveArmed: boolean;
  readonly activityObserved: boolean;
  readonly addAnother?: boolean | undefined;
  // The edited row as it was before the first Save applied it, so abandoning a
  // failed save can put the board back. Null when there is no row to restore.
  readonly restore: DraftPatch | null;
}

interface OverviewEditDialogState extends OverviewComposerState {
  readonly mode: "edit";
  readonly target: StatusOverviewEditTarget;
  readonly item: KanbanItem;
  readonly promotion?:
    | {
        readonly target: "current";
        readonly commandId: string;
        readonly sourceItem: KanbanItem;
        readonly pending: boolean;
      }
    | undefined;
}

interface OverviewCreateDialogState extends OverviewComposerState {
  readonly previousBatch?: readonly string[] | undefined;
  readonly batch?: readonly string[] | undefined;
  readonly mode: "create";
  readonly contextual?: boolean;
  readonly target: StatusOverviewCreateTarget;
}

export type OverviewItemDialogState = OverviewEditDialogState | OverviewCreateDialogState;

export function createOverviewComposerState(
  editor: ReadyEditor,
  target: StatusOverviewCreateTarget | StatusOverviewEditTarget,
  item: KanbanItem | null,
): OverviewComposerState {
  const view = editor.view.viewModel;
  const createTarget = "unitKind" in target ? target : null;
  return {
    generation: editor.generation,
    stableId: item?.stableId ?? null,
    week: target.source,
    editorAtOpen: editor,
    submission: null,
    seq: 0,
    draftStore: createItemEditDraftStore({
      item,
      products: view.products,
      activities: view.activityOptions,
      week: target.source,
      contextualEntry: createTarget !== null && item === null,
      currentUserName: view.currentUser.name,
      defaultProductId: createTarget?.unitKind === "product" ? createTarget.unitId : undefined,
      defaultStageName: createTarget?.unitKind === "product" ? createTarget.stageName : undefined,
      defaultActivityId: createTarget?.unitKind === "activity" ? createTarget.unitId : undefined,
      stageMemory: editor.draft.stageMemory,
      stagesForProduct: (productId) => ownedStagesForProject(editor.draft.section, productId),
    }),
  };
}
