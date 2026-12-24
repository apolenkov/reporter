"use client";

import type { ReportSectionReadModel } from "@weeklyreport/shared";
import type { ReactNode, RefObject } from "react";
import { useState } from "react";

import { useAppLocale } from "../../../../i18n/provider";
import { type MappedLeadForm } from "../../../report-sections";
import type { GridRowEditableRef } from "../../model/slide-grid-authors/slide-grid-rows";
import {
  applySlideInlineDecisionEdit,
  applySlideInlineItemEdit,
  applySlideInlineRiskEdit,
  deleteSlideInlineRecord,
} from "../../model/slide-grid-authors/slide-inline-draft";
import { resolveSlideInlineRecord } from "../../model/slide-grid-authors/slide-inline-edit";
import {
  getActiveDecisionRecord,
  getActiveItemRecord,
  getActiveRiskRecord,
  SlideInlineEditorDialogs,
} from "../slide-article-grid/slide-inline-editor-dialogs";
import {
  useInlineEditDialogData,
  useSlideDraftSaveMutation,
} from "./use-slide-inline-editor-support";

interface UseSlideInlineEditorArgs {
  readonly section: ReportSectionReadModel | null;
  readonly formData: MappedLeadForm | null;
  readonly canInlineEdit: boolean;
  readonly refetchSection: () => Promise<unknown>;
  // Stable container that takes focus when a delete removes its opener (C5246).
  readonly restoreFocusFallbackRef?: RefObject<HTMLElement | null> | undefined;
}

interface SlideInlineEditor {
  readonly onRowActivate?: ((ref: GridRowEditableRef) => void) | undefined;
  readonly dialogs: ReactNode;
  // An edit dialog or delete confirmation is open, so its draft is unsaved.
  readonly hasOpenDialog: boolean;
}

type ActiveRecord = { readonly ref: GridRowEditableRef } | null;
type ScopedRecordRef = {
  readonly sectionId: string;
  readonly ref: GridRowEditableRef;
} | null;
type ApplyEdit<T> = (
  section: ReportSectionReadModel,
  stableId: string,
  next: T,
) => ReportSectionReadModel;
type SaveDraftSection = (
  section: ReportSectionReadModel,
  nextSection: ReportSectionReadModel,
  operation: "saved" | "deleted",
) => void;

interface EditTarget<T> {
  readonly active: ActiveRecord;
  readonly applyEdit: ApplyEdit<T>;
}

function recordSaver<T>(
  context: Pick<InlineSaveHandlersArgs, "section" | "saveDraftSection">,
  { active, applyEdit }: EditTarget<T>,
) {
  return (next: T) => {
    const { section, saveDraftSection } = context;
    if (section === null || active === null) return;
    saveDraftSection(section, applyEdit(section, active.ref.stableId, next), "saved");
  };
}

interface InlineSaveHandlersArgs {
  readonly section: ReportSectionReadModel | null;
  readonly inlineEditRecord: ReturnType<typeof useInlineEditDialogData>["inlineEditRecord"];
  readonly pendingDeleteRef: GridRowEditableRef | null;
  readonly saveDraftSection: SaveDraftSection;
  readonly closePendingDelete: () => void;
}

function createInlineSaveHandlers(args: InlineSaveHandlersArgs) {
  const { section, pendingDeleteRef, saveDraftSection, closePendingDelete } = args;
  const activeItem = getActiveItemRecord(args.inlineEditRecord);
  const activeRisk = getActiveRiskRecord(args.inlineEditRecord);
  const activeDecision = getActiveDecisionRecord(args.inlineEditRecord);

  function onConfirmDelete() {
    if (section === null || pendingDeleteRef === null) {
      // The row this confirmation pointed at is gone; an open dialog with a
      // dead Confirm is worse than closing it.
      closePendingDelete();
      return;
    }
    saveDraftSection(section, deleteSlideInlineRecord(section, pendingDeleteRef), "deleted");
  }
  const onItemSave = recordSaver(args, {
    active: activeItem,
    applyEdit: applySlideInlineItemEdit,
  });
  const onRiskSave = recordSaver(args, {
    active: activeRisk,
    applyEdit: applySlideInlineRiskEdit,
  });
  const onDecisionSave = recordSaver(args, {
    active: activeDecision,
    applyEdit: applySlideInlineDecisionEdit,
  });

  return { onConfirmDelete, onItemSave, onRiskSave, onDecisionSave };
}

function refForSection(
  scoped: ScopedRecordRef,
  section: ReportSectionReadModel | null,
): GridRowEditableRef | null {
  return scoped?.sectionId === section?.reportSectionId ? (scoped?.ref ?? null) : null;
}

function useScopedRecordRefs(section: ReportSectionReadModel | null) {
  const [inlineEdit, setInlineEdit] = useState<ScopedRecordRef>(null);
  const [pendingDelete, setPendingDeleteRef] = useState<ScopedRecordRef>(null);
  // Refs belong to the section that opened them; reset on section change.
  // Adjusting state during render keeps the reset out of an effect.
  const sectionId = section?.reportSectionId ?? null;
  const [prevSectionId, setPrevSectionId] = useState(sectionId);
  if (sectionId !== prevSectionId) {
    setPrevSectionId(sectionId);
    setInlineEdit(null);
    setPendingDeleteRef(null);
  }
  const clearActive = (sectionId: string) => {
    setInlineEdit((current) => (current?.sectionId === sectionId ? null : current));
    setPendingDeleteRef((current) => (current?.sectionId === sectionId ? null : current));
  };
  return {
    inlineEditRef: refForSection(inlineEdit, section),
    pendingDeleteRef: refForSection(pendingDelete, section),
    setInlineEdit,
    setPendingDeleteRef,
    clearActive,
  };
}

interface EditSession extends UseSlideInlineEditorArgs {
  readonly locale: ReturnType<typeof useAppLocale>;
  readonly isPending: boolean;
  readonly inlineEditRecord: InlineSaveHandlersArgs["inlineEditRecord"];
  readonly refs: ReturnType<typeof useScopedRecordRefs>;
}

function rowActivation({ section, formData, canInlineEdit, locale, isPending, refs }: EditSession) {
  return (ref: GridRowEditableRef) => {
    if (isPending || !canInlineEdit || section === null || formData === null) return;
    if (resolveSlideInlineRecord(section, formData, { ref, locale }) === null) return;
    refs.setInlineEdit({ sectionId: section.reportSectionId, ref });
  };
}

function deleteRequest({ section, isPending, inlineEditRecord, refs }: EditSession) {
  return () => {
    if (isPending || section === null || inlineEditRecord === null) return;
    // Close the edit dialog when the delete confirmation takes over, so the
    // confirm never renders on top of a still-mounted, still-open editor.
    refs.setInlineEdit(null);
    refs.setPendingDeleteRef({
      sectionId: section.reportSectionId,
      ref: inlineEditRecord.ref,
    });
  };
}

function dialogCommands(session: EditSession) {
  const { isPending, canInlineEdit, refs } = session;
  return {
    onRowActivate: canInlineEdit ? rowActivation(session) : undefined,
    onCancelEdit: () => {
      if (!isPending) refs.setInlineEdit(null);
    },
    onRequestDelete: deleteRequest(session),
    onCancelDelete: () => {
      if (!isPending) refs.setPendingDeleteRef(null);
    },
  };
}

function useInlineEditCommands(args: UseSlideInlineEditorArgs) {
  const { section, formData, refetchSection } = args;
  const locale = useAppLocale();
  const refs = useScopedRecordRefs(section);
  const { saveDraftSection, isPending } = useSlideDraftSaveMutation({
    refetchSection,
    onSaved: refs.clearActive,
  });
  const { inlineEditRef, pendingDeleteRef } = refs;
  const dialogData = useInlineEditDialogData({
    section,
    formData,
    inlineEditRef,
    pendingDeleteRef,
  });
  const { inlineEditRecord } = dialogData;
  const saveHandlers = createInlineSaveHandlers({
    section,
    inlineEditRecord,
    pendingDeleteRef: dialogData.pendingDeleteRecord?.ref ?? null,
    saveDraftSection,
    closePendingDelete: () => {
      refs.setPendingDeleteRef(null);
    },
  });
  const commands = dialogCommands({ ...args, locale, isPending, inlineEditRecord, refs });

  return { ...dialogData, ...saveHandlers, ...commands, isPending };
}

export function useSlideInlineEditor(args: UseSlideInlineEditorArgs): SlideInlineEditor {
  const commands = useInlineEditCommands(args);
  return {
    onRowActivate: commands.onRowActivate,
    hasOpenDialog: commands.inlineEditRecord !== null || commands.pendingDeleteRecord !== null,
    dialogs: (
      <SlideInlineEditorDialogs
        isPending={commands.isPending}
        inlineEditRecord={commands.inlineEditRecord}
        pendingDeleteRecord={commands.pendingDeleteRecord}
        currentUserName={args.formData?.currentUser.name}
        dialogProducts={commands.dialogProducts}
        dialogActivities={commands.dialogActivities}
        dialogRanks={commands.dialogRanks}
        dialogRisks={commands.dialogRisks}
        stagesForProduct={commands.stagesForProduct}
        onItemSave={commands.onItemSave}
        onRiskSave={commands.onRiskSave}
        onDecisionSave={commands.onDecisionSave}
        onCancelEdit={commands.onCancelEdit}
        onRequestDelete={commands.onRequestDelete}
        onConfirmDelete={commands.onConfirmDelete}
        onCancelDelete={commands.onCancelDelete}
        restoreFocusFallbackRef={args.restoreFocusFallbackRef}
      />
    ),
  };
}
