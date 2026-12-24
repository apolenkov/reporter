import type { SetStateAction } from "react";

import type { DraftStageMemory } from "../../model/draft-stage-memory";
import type {
  ParentActivityOption,
  RecordParent,
} from "../../model/lead-submit-readiness/record-parent";
import { resolveRecordParent } from "../../model/lead-submit-readiness/record-parent";
import { resolveInitialStageNames } from "../../model/stage-ownership/stage-ownership";
import type { ItemStatus, KanbanItem, Product } from "../../model/status-overview-next-step/types";
import { resolveInitialItem } from "../item-card-status-icons/item-edit-dialog-helpers";

export interface ItemEditDraftSeed {
  readonly item: KanbanItem | null;
  readonly products: readonly Product[];
  readonly activities: readonly ParentActivityOption[];
  readonly week: "current" | "next";
  readonly contextualEntry?: boolean;
  readonly currentUserName?: string | undefined;
  readonly defaultProductId?: string | undefined;
  readonly defaultStageName?: string | undefined;
  readonly defaultActivityId?: string | undefined;
  // Open-draft stage memory and the product stage ownership it is scoped by.
  readonly stageMemory?: DraftStageMemory | undefined;
  readonly stagesForProduct?: ((productId: string) => readonly string[]) | undefined;
}

export interface ItemEditDraftFields {
  readonly text: string;
  readonly nextStepText: string;
  readonly status: ItemStatus;
  readonly pausedReason: string;
  readonly parent: RecordParent;
  readonly priorityRank: number | null;
  readonly stageNames: string[];
}

export interface ItemEditDraftSetters {
  readonly setText: (value: SetStateAction<string>) => void;
  readonly setNextStepText: (value: SetStateAction<string>) => void;
  readonly setStatus: (value: SetStateAction<ItemStatus>) => void;
  readonly setStartingStatus: (value: ItemStatus) => void;
  readonly setPausedReason: (value: SetStateAction<string>) => void;
  readonly setParent: (value: SetStateAction<RecordParent>) => void;
  readonly setPriorityRank: (value: SetStateAction<number | null>) => void;
  readonly setStageNames: (value: SetStateAction<string[]>) => void;
}

export interface ItemEditDraftStore {
  readonly initial: KanbanItem;
  readonly baseline: ItemEditDraftFields;
  readonly isCreate: boolean;
  readonly isDirty: (snapshot?: ItemEditDraftFields, reference?: ItemEditDraftFields) => boolean;
  readonly getSnapshot: () => ItemEditDraftFields;
  readonly isStatusChosen: () => boolean;
  readonly restoreSnapshot: (snapshot: ItemEditDraftFields, statusChosen: boolean) => void;
  readonly subscribe: (listener: () => void) => () => void;
  readonly setters: ItemEditDraftSetters;
}

function explicitStageSeed(args: ItemEditDraftSeed, productId: string | undefined) {
  return args.item === null && productId !== undefined && productId === args.defaultProductId
    ? args.defaultStageName
    : undefined;
}

function initialStages(args: ItemEditDraftSeed, productId: string | undefined, isCreate: boolean) {
  const stageNames = resolveInitialStageNames({
    isCreate,
    storedStageNames: args.item?.stageNames,
    rememberedStageName: productId === undefined ? undefined : args.stageMemory?.recall(productId),
    availableStages: productId === undefined ? [] : (args.stagesForProduct?.(productId) ?? []),
  });
  const explicitStage = explicitStageSeed(args, productId);
  if (explicitStage) return [explicitStage];
  if (stageNames.length > 0 || !args.contextualEntry || !isCreate || !productId)
    return [...stageNames];
  return args.stagesForProduct?.(productId).slice(0, 1) ?? [];
}

function seedParent(args: ItemEditDraftSeed, initial: KanbanItem): RecordParent {
  const isCreate = args.item === null;
  return resolveRecordParent(
    initial,
    {
      activityId: isCreate ? args.defaultActivityId : undefined,
      productId: isCreate ? args.defaultProductId : undefined,
    },
    { activities: args.activities, products: args.products },
  );
}

function startingStatus(args: ItemEditDraftSeed, initial: KanbanItem): ItemStatus {
  return args.contextualEntry && args.item === null && args.week === "current"
    ? "completed"
    : initial.status;
}

function seedDraft(args: ItemEditDraftSeed) {
  const isCreate = args.item === null;
  const initial = resolveInitialItem({
    item: args.item,
    week: args.week,
    seedProduct: isCreate
      ? args.products.find((product) => product.id === args.defaultProductId)
      : undefined,
    currentUserName: args.currentUserName,
  });
  const parent = seedParent(args, initial);
  const productId = parent.kind === "product" ? parent.id : undefined;
  const snapshot: ItemEditDraftFields = {
    text: initial.text,
    nextStepText: initial.nextStepText ?? "",
    status: startingStatus(args, initial),
    pausedReason: args.item?.pausedReason ?? "",
    parent,
    priorityRank: args.item?.priorityRank ?? null,
    stageNames: initialStages(args, productId, isCreate),
  };
  return { isCreate, initial, snapshot };
}

type UpdateDraft = <Key extends keyof ItemEditDraftFields>(
  key: Key,
  value: SetStateAction<ItemEditDraftFields[Key]>,
) => void;

// The one mutable holder of an open composer; everything else reads through it.
function createDraftCell(seeded: ItemEditDraftFields) {
  // statusChosen is true once the lead picked a progress themselves: a later
  // week switch must not replace that choice with the week's starting progress.
  const state = { snapshot: seeded, statusChosen: false };
  const listeners = new Set<() => void>();
  const publish = (next: ItemEditDraftFields) => {
    state.snapshot = next;
    listeners.forEach((listener) => {
      listener();
    });
  };
  const update: UpdateDraft = (key, value) => {
    const previous = state.snapshot;
    const next = typeof value === "function" ? value(previous[key]) : value;
    if (!Object.is(next, previous[key])) publish({ ...previous, [key]: next });
  };
  const choose = (statusChosen: boolean) => {
    state.statusChosen = statusChosen;
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  return { state, publish, update, choose, subscribe };
}

function draftSetters(update: UpdateDraft, choose: () => void): ItemEditDraftSetters {
  return {
    setText: (value: SetStateAction<string>) => {
      update("text", value);
    },
    setNextStepText: (value: SetStateAction<string>) => {
      update("nextStepText", value);
    },
    setStatus: (value: SetStateAction<ItemStatus>) => {
      choose();
      update("status", value);
    },
    // The week's starting progress; never counts as the lead's own choice.
    setStartingStatus: (value: ItemStatus) => {
      update("status", value);
    },
    setPausedReason: (value: SetStateAction<string>) => {
      update("pausedReason", value);
    },
    setParent: (value: SetStateAction<RecordParent>) => {
      update("parent", value);
    },
    setPriorityRank: (value: SetStateAction<number | null>) => {
      update("priorityRank", value);
    },
    setStageNames: (value: SetStateAction<string[]>) => {
      update("stageNames", value);
    },
  };
}

// Owned by one open composer, never shared between users or report sessions.
// Keeping it above a timeline row preserves input when save echoes re-key rows.
export function createItemEditDraftStore(args: ItemEditDraftSeed): ItemEditDraftStore {
  const { isCreate, initial, snapshot: baseline } = seedDraft(args);
  const { state, publish, update, choose, subscribe } = createDraftCell(baseline);
  return {
    initial,
    baseline,
    isCreate,
    // Any field change (not only text) makes the draft worth confirming.
    isDirty: (snapshot = state.snapshot, reference = baseline) =>
      JSON.stringify(snapshot) !== JSON.stringify(reference),
    getSnapshot: () => state.snapshot,
    isStatusChosen: () => state.statusChosen,
    restoreSnapshot: (snapshot: ItemEditDraftFields, statusChosen: boolean) => {
      choose(statusChosen);
      if (state.snapshot !== snapshot) publish(snapshot);
    },
    subscribe,
    setters: draftSetters(update, () => {
      choose(true);
    }),
  };
}
