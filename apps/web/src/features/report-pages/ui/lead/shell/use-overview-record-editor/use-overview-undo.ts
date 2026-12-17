import { useState } from "react";
import { toast } from "sonner";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import type { DraftPatch, ItemReplyScope } from "../../../../../report-sections";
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
import {
  type ConfirmedUndo,
  type RestoreConditions,
  type Reverse,
  useUndoOfferRefs,
} from "./use-overview-record-editor";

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

export interface OverviewUndoWrite extends RestoreConditions {
  destination?: "current" | "next" | undefined;
  section: ReadyEditor["draft"]["section"];
  target: UndoTarget;
  patch: DraftPatch;
  reverse: Reverse;
  message: string;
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
  t: AppTranslator<"leadErrors">,
): Promise<string | false> {
  if (!ready || ready.view.viewModel.isReadOnly) return false;
  if (
    ready.draft.section !== change.section ||
    ready.outcomes.pending ||
    ready.draft.saveRecovery
  ) {
    toast.error(t("overview.stillSavingPreviousUpdate"));
    return false;
  }
  const expected = await persist(ready, change.target, change.patch);
  if (expected === false) toast.error(t("overview.saveNotConfirmedToast"));
  return expected;
}

export function useOverviewUndo(
  editor: ReadyEditor | null,
  editing: boolean,
  editingId: string | null,
): UseOverviewUndoResult {
  const t = useTranslations("leadErrors");
  const locale = useAppLocale();
  const { environment, offers } = useUndoOfferRefs(editor, editing, editingId);
  const [headerUndo, setHeaderUndo] = useState<ActiveHeaderUndo | null>(null);
  const { latest, until } = useEditorSettle(editor);
  const persist = (ready: ReadyEditor, target: UndoTarget, patch: DraftPatch) =>
    persistOverviewChange(ready, target, patch, until);
  const undo = (offer: ConfirmedUndo) => {
    const handled = executeUndo({
      offer,
      ready: latest.current,
      environment: environment.current,
      persist,
      locale,
      t,
    });
    if (handled) setHeaderUndo((current) => (current?.offer === offer ? null : current));
    return handled;
  };
  const announce = ({ message, destination, ...saved }: UndoOffer) => {
    const confirmed: ConfirmedUndo = { ...saved, changed: false };
    setHeaderUndo({ offer: confirmed, label: message });
    announceUndo({
      offer: confirmed,
      message,
      destination,
      context: {
        offers: offers.current,
        undo,
        inScope: () => latest.current?.draft.receiptScope === saved.scope,
      },
      locale,
      t,
    });
  };
  const commit = async ({ section, target, patch, message }: OverviewCommitChange) => {
    const expected = await persistGuarded(latest.current, { section, target, patch }, persist, t);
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
    const expected = await persistGuarded(ready, { section, target, patch }, persist, t);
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

function executeUndo({
  offer,
  ready,
  environment,
  persist,
  locale,
  t,
}: {
  readonly offer: ConfirmedUndo;
  readonly ready: ReadyEditor | null;
  readonly environment: {
    readonly editing: boolean;
    readonly editingId: string | null;
    readonly reply: ItemReplyScope | null;
  };
  readonly persist: (
    ready: ReadyEditor,
    target: UndoTarget,
    patch: DraftPatch,
  ) => Promise<string | false>;
  readonly locale: "en" | "ru";
  readonly t: AppTranslator<"leadErrors">;
}) {
  const { editing: open, reply: scope } = environment;
  if (ready?.draft.receiptScope !== offer.scope || ready.view.viewModel.isReadOnly) {
    toast.error(t("overview.undoDeletedChanged"));
    return true;
  }
  const changed =
    offer.changed || offer.signature !== workSignature(ready.draft.section, offer.target);
  const reason = undoRefusal(
    {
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
    },
    locale,
  );
  if (reason) {
    toast.error(offer.input && open ? t("overview.putBackOpenForm") : reason);
    return changed;
  }
  const patch = offer.reverse(ready);
  if (!patch) {
    toast.error(t("overview.undoDeletedChanged"));
    return true;
  }
  if (patch.kind === "restore-input") {
    offer.changed = true;
    patch.restore();
    return true;
  }
  if (patch.kind === "restore-outcome") return restoreOutcome({ ready, offer, patch, locale, t });
  offer.changed = true;
  void persist(ready, offer.target, patch).then((signature) => {
    if (signature === false) toast.error(t("overview.undoNotConfirmed"));
    else toast.success(t("overview.changeUndone"));
  });
  return true;
}

function announceUndo({
  offer,
  message,
  destination,
  context,
  locale,
  t,
}: {
  readonly offer: ConfirmedUndo;
  readonly message: string;
  readonly destination?: "current" | "next" | undefined;
  readonly context: {
    readonly offers: Set<ConfirmedUndo>;
    readonly undo: (offer: ConfirmedUndo) => boolean;
    readonly inScope: () => boolean;
  };
  readonly locale: "en" | "ru";
  readonly t: AppTranslator<"leadErrors">;
}) {
  context.offers.add(offer);
  const release = () => {
    context.offers.delete(offer);
  };
  toast.success(message, {
    duration: 8000,
    ...undoDestinationAction(destination, offer.target, context.inScope, locale),
    action: {
      label: t("overview.undoLabel"),
      onClick: (event) => {
        if (!context.undo(offer)) event.preventDefault();
      },
    },
    onAutoClose: release,
    onDismiss: release,
  });
}

function restoreOutcome({
  ready,
  offer,
  patch,
  locale,
  t,
}: {
  readonly ready: ReadyEditor;
  readonly offer: ConfirmedUndo;
  readonly patch: Extract<NonNullable<ReturnType<Reverse>>, { kind: "restore-outcome" }>;
  readonly locale: "en" | "ru";
  readonly t: AppTranslator<"leadErrors">;
}) {
  if (!ready.outcomes.canExecute) {
    toast.error(ready.outcomes.blockedReason ?? t("overview.stillSavingUndo"));
    return false;
  }
  offer.changed = true;
  void ready.outcomes
    .restore(
      { recordId: patch.recordId, undoEventId: patch.undoEventId, commandId: crypto.randomUUID() },
      patch.stableId,
    )
    .then(() => toast.success(t("overview.changeUndone")))
    .catch((error: unknown) => toast.error(undoFailureMessage(error, locale)));
  return true;
}
