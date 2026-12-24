import { useState } from "react";
import { toast } from "sonner";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import type { DraftPatch, ItemReplyScope } from "../../../../../report-sections";
import { persistOverviewChange } from "../overview-input-provider/overview-persist-change";
import {
  restoreOutcome,
  undoDestinationAction,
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

export interface UseOverviewUndoResult {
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
export type UndoOffer = Omit<ConfirmedUndo, "changed" | "invalidate"> & {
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

type Persist = (
  ready: ReadyEditor,
  target: UndoTarget,
  patch: DraftPatch,
) => Promise<string | false>;

interface PersistTools {
  readonly persist: Persist;
  readonly t: AppTranslator<"leadErrors">;
}

async function persistGuarded(
  ready: ReadyEditor | null,
  change: Pick<OverviewCommitChange, "section" | "target" | "patch">,
  { persist, t }: PersistTools,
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

interface OverviewWriteContext extends PersistTools {
  readonly latest: { readonly current: ReadyEditor | null };
  readonly announce: (offer: UndoOffer) => void;
}

function overviewWrites({ latest, announce, persist, t }: OverviewWriteContext) {
  const commit = async ({ section, target, patch, message }: OverviewCommitChange) => {
    const change = { section, target, patch };
    const expected = await persistGuarded(latest.current, change, { persist, t });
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
    const expected = await persistGuarded(ready, { section, target, patch }, { persist, t });
    if (expected === false || !ready) return false;
    const scope = ready.draft.receiptScope;
    const offer = { target, signature: expected, destination, ...rest, reverse, message, scope };
    announce(offer);
    return true;
  };
  return { write, commit };
}

function confirmedOffer(saved: Omit<ConfirmedUndo, "changed" | "invalidate">): ConfirmedUndo {
  const confirmed: ConfirmedUndo = {
    ...saved,
    changed: false,
    invalidate: () => {
      confirmed.changed = true;
    },
  };
  return confirmed;
}

function headerUndoAction(
  headerUndo: ActiveHeaderUndo | null,
  editor: ReadyEditor | null,
  undo: (offer: ConfirmedUndo) => boolean,
): LatestOverviewUndo | null {
  if (!headerUndo || !isOfferStillValid(headerUndo.offer, editor)) return null;
  return {
    label: headerUndo.label,
    trigger: () => {
      undo(headerUndo.offer);
    },
  };
}

function useUndoState(editor: ReadyEditor | null, editing: boolean, editingId: string | null) {
  const t = useTranslations("leadErrors");
  const locale = useAppLocale();
  const { environment, offers } = useUndoOfferRefs(editor, editing, editingId);
  const [headerUndo, setHeaderUndo] = useState<ActiveHeaderUndo | null>(null);
  const { latest, until } = useEditorSettle(editor);
  const persist: Persist = (ready, target, patch) =>
    persistOverviewChange(ready, target, { patch, until });
  return { t, locale, environment, offers, headerUndo, setHeaderUndo, latest, persist };
}

export function useOverviewUndo(
  editor: ReadyEditor | null,
  editing: boolean,
  editingId: string | null,
): UseOverviewUndoResult {
  const { t, locale, environment, offers, headerUndo, setHeaderUndo, latest, persist } =
    useUndoState(editor, editing, editingId);
  const undo = (offer: ConfirmedUndo) => {
    const ready = latest.current;
    const run = { offer, ready, environment: environment.current, persist, locale, t };
    const handled = executeUndo(run);
    if (handled) setHeaderUndo((current) => (current?.offer === offer ? null : current));
    return handled;
  };
  const announce = ({ message, destination, ...saved }: UndoOffer) => {
    const offer = confirmedOffer(saved);
    setHeaderUndo({ offer, label: message });
    const inScope = () => latest.current?.draft.receiptScope === saved.scope;
    const context = { offers: offers.current, undo, inScope };
    announceUndo({ offer, message, destination, context, locale, t });
  };
  const latestUndo = headerUndoAction(headerUndo, editor, undo);
  return { ...overviewWrites({ latest, announce, persist, t }), announce, latestUndo };
}

function targetStableIds(target: UndoTarget): readonly string[] {
  return target.stableIds ?? [target.stableId];
}

function hasUnsentReply(scope: ItemReplyScope | null, sectionId: string, target: UndoTarget) {
  return targetStableIds(target).some((id) => !!scope?.store.read(`${sectionId}:${id}`).value);
}

interface UndoRun {
  readonly offer: ConfirmedUndo;
  readonly ready: ReadyEditor | null;
  readonly environment: {
    readonly editing: boolean;
    readonly editingId: string | null;
    readonly reply: ItemReplyScope | null;
  };
  readonly persist: Persist;
  readonly locale: "en" | "ru";
  readonly t: AppTranslator<"leadErrors">;
}

type ScopedUndoRun = UndoRun & { readonly ready: ReadyEditor };

function occupiedWeek({ offer, ready }: ScopedUndoRun) {
  return offer.restoreWeek &&
    ready.draft.section.items.some(
      (row) => row.type === offer.restoreWeek && row.stableId === offer.target.stableId,
    )
    ? offer.restoreWeek
    : undefined;
}

function refusalFor(run: ScopedUndoRun, changed: boolean) {
  const { offer, ready, environment, locale } = run;
  return undoRefusal(
    {
      ownEditor: targetStableIds(offer.target).includes(environment.editingId ?? ""),
      deletion: offer.deletion === true,
      occupied: occupiedWeek(run),
      saving: ready.draft.autosave.isInFlight || ready.outcomes.pending,
      editing: environment.editing,
      reply: hasUnsentReply(environment.reply, ready.draft.section.reportSectionId, offer.target),
      changed: changed || !!ready.draft.saveRecovery,
    },
    locale,
  );
}

function applyReverse(run: ScopedUndoRun): boolean {
  const { offer, ready, persist, locale, t } = run;
  const patch = offer.reverse(ready);
  if (!patch) {
    toast.error(t("overview.undoDeletedChanged"));
    return true;
  }
  if (patch.kind === "restore-input") {
    offer.invalidate();
    patch.restore();
    return true;
  }
  if (patch.kind === "restore-outcome") return restoreOutcome({ ready, offer, patch, locale, t });
  offer.invalidate();
  void persist(ready, offer.target, patch).then((signature) => {
    if (signature === false) toast.error(t("overview.undoNotConfirmed"));
    else toast.success(t("overview.changeUndone"));
  });
  return true;
}

function executeUndo(run: UndoRun): boolean {
  const { offer, ready, environment, t } = run;
  if (ready?.draft.receiptScope !== offer.scope || ready.view.viewModel.isReadOnly) {
    toast.error(t("overview.undoDeletedChanged"));
    return true;
  }
  const scoped = { ...run, ready };
  const changed =
    offer.changed || offer.signature !== workSignature(ready.draft.section, offer.target);
  const reason = refusalFor(scoped, changed);
  if (reason) {
    toast.error(offer.input && environment.editing ? t("overview.putBackOpenForm") : reason);
    return changed;
  }
  return applyReverse(scoped);
}

interface UndoAnnouncement {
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
}

function announceUndo({ offer, message, destination, context, locale, t }: UndoAnnouncement) {
  context.offers.add(offer);
  const release = () => {
    context.offers.delete(offer);
  };
  toast.success(message, {
    duration: 8000,
    ...undoDestinationAction(destination, offer.target, { inScope: context.inScope, locale }),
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
