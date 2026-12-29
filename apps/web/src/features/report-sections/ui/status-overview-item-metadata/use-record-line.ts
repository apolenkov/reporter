import { type RefObject, useContext, useId, useRef, useState, useSyncExternalStore } from "react";

import { useAppLocale } from "../../../../i18n/provider";
import { usePhone } from "../../../../shared/hooks/viewport/use-phone";
import { overviewMoveReason } from "../../model/lead-submit-readiness/overview-move-reason";
import {
  type ActiveRecordEditor,
  OverviewRecordContext,
} from "../overview-record-context/overview-record-context";
import type { ActionProps } from "../status-overview-inline-item-editor/status-overview-item-actions";

const idleSubscribe = () => () => undefined;

interface RecordEditorState {
  readonly editor: ActiveRecordEditor | null;
  readonly submitted: boolean;
  readonly suspended: boolean;
  readonly dirty: boolean;
}

function useRecordEditor(item: ActionProps["item"]): RecordEditorState {
  const phone = usePhone();
  const { active, submitted } = useContext(OverviewRecordContext);
  const editor = active?.source === item.source && active.id === item.recordId ? active : null;
  const dirty = useSyncExternalStore(
    editor?.store.subscribe ?? idleSubscribe,
    () => editor?.store.isDirty() ?? false,
    () => false,
  );
  // Only the non-modal popover leaves the row visible beside the draft.
  const showDirty = dirty && !phone && !editor?.detailsOpen;
  return { editor, submitted, dirty: showDirty, suspended: !!active };
}

interface RecordPanels {
  readonly reading: boolean;
  readonly setReading: (open: boolean) => void;
  readonly discussion: boolean;
  readonly setDiscussion: (open: boolean) => void;
  readonly discussionOrigin: RefObject<HTMLElement | null>;
  readonly trigger: RefObject<HTMLButtonElement | null>;
  readonly commentsId: string;
  readonly openDiscussion: () => void;
}

function useRecordPanels(): RecordPanels {
  const [reading, setReading] = useState(false);
  const [discussion, setDiscussion] = useState(false);
  const discussionOrigin = useRef<HTMLElement | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const commentsId = useId();
  function openDiscussion() {
    discussionOrigin.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setDiscussion(true);
  }
  return {
    reading,
    setReading,
    discussion,
    setDiscussion,
    discussionOrigin,
    trigger,
    commentsId,
    openDiscussion,
  };
}

// Keep the slot only if this row had the control before the dialog suspended handlers.
export function useEditSlot(suspended: boolean, visible: boolean): boolean {
  const [hadAction, setHadAction] = useState(!suspended && visible);
  if (!suspended && hadAction !== visible) setHadAction(visible);
  return suspended && !visible && hadAction;
}

export interface RecordLineState extends RecordEditorState, RecordPanels {
  readonly reserveEdit: boolean;
  readonly editable: boolean;
  readonly openRecord: () => void;
  readonly moveReason: string | undefined;
}

/** What one record row can do and which of its windows is open. */
export function useRecordLine(props: ActionProps): RecordLineState {
  const { item, onEditItem, onEditItemText } = props;
  const locale = useAppLocale();
  const record = useRecordEditor(item);
  const panels = useRecordPanels();
  const editable =
    !!item.editTarget && (!!onEditItem || !!onEditItemText || !!record.editor) && !record.submitted;
  // The pencil can remount with the status. Text-only editing never shows it.
  const reserveEdit = useEditSlot(record.suspended, editable && !!onEditItem && !panels.reading);
  function openRecord() {
    if (editable) onEditItem?.(item.editTarget);
    else panels.setReading(true);
  }
  return {
    ...record,
    ...panels,
    reserveEdit: reserveEdit && !!item.editTarget && !record.submitted,
    editable,
    openRecord,
    moveReason: overviewMoveReason(item, props.occupied ?? false, locale),
  };
}
