import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import {
  type DraftPatch,
  type ItemReplyScope,
  useItemReplyScope,
} from "../../../../../report-sections";
import { persistOverviewChange } from "../overview-input-provider/overview-persist-change";
import {
  undoDestinationAction,
  undoFailureMessage,
  undoRefusal,
  type UndoTarget,
  workSignature,
} from "../overview-record-state/overview-undo";
import { useEditorSettle } from "../retained-record-copy-form/use-editor-settle";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";

export interface LatestOverviewUndo {
  readonly label: string;
  readonly trigger: () => void;
}

export interface OverviewCommitChange {
  readonly section: ReadyEditor["draft"]["section"];
  readonly target: UndoTarget;
  readonly patch: DraftPatch;
  readonly message: string;
}

interface UseOverviewUndoResult {
  write: (change: OverviewUndoWrite) => Promise<boolean>;
  commit: (change: OverviewCommitChange) => Promise<boolean>;
  announce: ({ message, destination, ...saved }: UndoOffer) => void;
  latestUndo: LatestOverviewUndo | null;
}

type Reverse = (editor: ReadyEditor) =>
  | DraftPatch
  | { kind: "restore-input"; restore: () => void }
  | {
      kind: "restore-outcome";
      recordId: string;
      stableId: string;
      undoEventId: string;
    }
  | null;
interface RestoreConditions {
  input?: boolean;
  deletion?: boolean;
  restoreWeek?: "current" | "next";
}
export interface OverviewUndoWrite extends RestoreConditions {
  destination?: "current" | "next" | undefined;
  section: ReadyEditor["draft"]["section"];
  target: UndoTarget;
  patch: DraftPatch;
  reverse: Reverse;
  message: string;
}
interface ConfirmedUndo extends RestoreConditions {
  target: UndoTarget;
  scope: string;
  signature: string;
  changed: boolean;
  reverse: Reverse;
}

export type UndoOffer = Omit<ConfirmedUndo, "changed"> & {
  message: string;
  destination?: "current" | "next" | undefined;
};
interface ActiveHeaderUndo {
  readonly offer: ConfirmedUndo;
  readonly label: string;
}

function isOfferStillValid(offer: ConfirmedUndo, editor: ReadyEditor | null): boolean {
  return (
    !offer.changed &&
    editor !== null &&
    !editor.view.viewModel.isReadOnly &&
    editor.draft.receiptScope === offer.scope &&
    workSignature(editor.draft.section, offer.target) === offer.signature
  );
}

async function persistGuarded(
  ready: ReadyEditor | null,
  change: Pick<OverviewCommitChange, "section" | "target" | "patch">,
  persist: (ready: ReadyEditor, target: UndoTarget, patch: DraftPatch) => Promise<string | false>,
): Promise<string | false> {
  if (!ready || ready.view.viewModel.isReadOnly) return false;
  if (
    ready.draft.section !== change.section ||
    ready.outcomes.pending ||
    ready.draft.saveRecovery
  ) {
    toast.error("Still saving a previous update. Try again in a moment.");
    return false;
  }
  const expected = await persist(ready, change.target, change.patch);
  if (expected === false) toast.error("The save was not confirmed.");
  return expected;
}

function useUndoOfferRefs(editor: ReadyEditor | null, editing: boolean, editingId: string | null) {
  const reply = useItemReplyScope();
  const environment = useRef({ editing, editingId, reply });
  const offers = useRef(new Set<ConfirmedUndo>());
  useEffect(() => {
    environment.current = { editing, editingId, reply };
    for (const offer of offers.current) {
      if (
        editor?.draft.receiptScope !== offer.scope ||
        workSignature(editor.draft.section, offer.target) !== offer.signature
      )
        offer.changed = true;
    }
  }, [editor, editing, editingId, reply]);
  useEffect(() => {
    const active = offers.current;
    return () => {
      for (const offer of active) offer.changed = true;
      active.clear();
    };
  }, []);
  return { environment, offers };
}

export function useOverviewUndo(
  editor: ReadyEditor | null,
  editing: boolean,
  editingId: string | null,
): UseOverviewUndoResult {
  const { environment, offers } = useUndoOfferRefs(editor, editing, editingId);
  const [headerUndo, setHeaderUndo] = useState<ActiveHeaderUndo | null>(null);
  const { latest, until } = useEditorSettle(editor);
  const persist = (ready: ReadyEditor, target: UndoTarget, patch: DraftPatch) =>
    persistOverviewChange(ready, target, patch, until);
  const undo = (offer: ConfirmedUndo) => {
    const handled = executeUndo(offer, latest.current, environment.current, persist);
    if (handled) setHeaderUndo((current) => (current?.offer === offer ? null : current));
    return handled;
  };
  const announce = ({ message, destination, ...saved }: UndoOffer) => {
    const confirmed: ConfirmedUndo = { ...saved, changed: false };
    setHeaderUndo({ offer: confirmed, label: message });
    announceUndo(
      confirmed,
      { message, destination },
      {
        offers: offers.current,
        undo,
        inScope: () => latest.current?.draft.receiptScope === saved.scope,
      },
    );
  };
  const commit = async ({ section, target, patch, message }: OverviewCommitChange) => {
    const expected = await persistGuarded(latest.current, { section, target, patch }, persist);
    if (expected === false) return false;
    toast.success(message);
    return true;
  };
  const write = async ({
    section,
    target,
    patch,
    reverse,
    message,
    destination,
    ...rest
  }: OverviewUndoWrite) => {
    const ready = latest.current;
    const expected = await persistGuarded(ready, { section, target, patch }, persist);
    if (expected === false || !ready) return false;
    announce({
      target,
      signature: expected,
      destination,
      ...rest,
      reverse,
      message,
      scope: ready.draft.receiptScope,
    });
    return true;
  };
  const latestUndo: LatestOverviewUndo | null =
    headerUndo && isOfferStillValid(headerUndo.offer, editor)
      ? {
          label: headerUndo.label,
          trigger: () => {
            undo(headerUndo.offer);
          },
        }
      : null;
  return { write, commit, announce, latestUndo };
}

function targetStableIds(target: UndoTarget): readonly string[] {
  return target.stableIds ?? [target.stableId];
}

function hasUnsentReply(scope: ItemReplyScope | null, sectionId: string, target: UndoTarget) {
  return targetStableIds(target).some((id) => !!scope?.store.read(`${sectionId}:${id}`).value);
}

function executeUndo(
  offer: ConfirmedUndo,
  ready: ReadyEditor | null,
  environment: {
    editing: boolean;
    editingId: string | null;
    reply: ItemReplyScope | null;
  },
  persist: (ready: ReadyEditor, target: UndoTarget, patch: DraftPatch) => Promise<string | false>,
) {
  const { editing: open, reply: scope } = environment;
  if (ready?.draft.receiptScope !== offer.scope || ready.view.viewModel.isReadOnly) {
    toast.error("Can’t undo: this work changed after that.");
    return true;
  }
  const changed =
    offer.changed || offer.signature !== workSignature(ready.draft.section, offer.target);
  const reason = undoRefusal({
    ownEditor: targetStableIds(offer.target).includes(environment.editingId ?? ""),
    deletion: offer.deletion === true,
    occupied:
      offer.restoreWeek &&
      ready.draft.section.items.some(
        (row) => row.type === offer.restoreWeek && row.stableId === offer.target.stableId,
      )
        ? offer.restoreWeek
        : undefined,
    saving: ready.draft.autosave.isInFlight || ready.outcomes.pending,
    editing: open,
    reply: hasUnsentReply(scope, ready.draft.section.reportSectionId, offer.target),
    changed: changed || !!ready.draft.saveRecovery,
  });
  if (reason) {
    toast.error(
      offer.input && open ? "Can’t put it back now: save or cancel the open form first." : reason,
    );
    return changed;
  }
  const patch = offer.reverse(ready);
  if (!patch) {
    toast.error("Can’t undo: this work changed after that.");
    return true;
  }
  if (patch.kind === "restore-input") {
    offer.changed = true;
    patch.restore();
    return true;
  }
  if (patch.kind === "restore-outcome") return restoreOutcome(ready, offer, patch);
  offer.changed = true;
  void persist(ready, offer.target, patch).then((signature) => {
    if (signature === false) toast.error("Undo was not confirmed.");
    else toast.success("Change undone.");
  });
  return true;
}

function announceUndo(
  offer: ConfirmedUndo,
  { message, destination }: Pick<UndoOffer, "message" | "destination">,
  context: {
    offers: Set<ConfirmedUndo>;
    undo: (offer: ConfirmedUndo) => boolean;
    inScope: () => boolean;
  },
) {
  context.offers.add(offer);
  const release = () => {
    context.offers.delete(offer);
  };
  toast.success(message, {
    duration: 8000,
    ...undoDestinationAction(destination, offer.target, context.inScope),
    action: {
      label: "Undo",
      onClick: (event) => {
        if (!context.undo(offer)) event.preventDefault();
      },
    },
    onAutoClose: release,
    onDismiss: release,
  });
}

function restoreOutcome(
  ready: ReadyEditor,
  offer: ConfirmedUndo,
  patch: Extract<NonNullable<ReturnType<Reverse>>, { kind: "restore-outcome" }>,
) {
  if (!ready.outcomes.canExecute) {
    toast.error(ready.outcomes.blockedReason ?? "Still saving. Try Undo in a moment.");
    return false;
  }
  offer.changed = true;
  void ready.outcomes
    .restore(
      { recordId: patch.recordId, undoEventId: patch.undoEventId, commandId: crypto.randomUUID() },
      patch.stableId,
    )
    .then(() => toast.success("Change undone."))
    .catch((error: unknown) => toast.error(undoFailureMessage(error)));
  return true;
}
