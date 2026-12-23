import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Textarea } from "@weeklyreport/ui/components/ui/forms/controls";
import { Pencil } from "lucide-react";
import { type JSX, type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import type { ActiveRecordEditor } from "../overview-record-context/overview-record-context";
import { StageIcon } from "../overview-record-context/overview-stages";
import type { ActionProps } from "../status-overview-inline-item-editor/status-overview-item-actions";

function itemPriorityLabel(
  item: StatusOverviewItem,
  t: AppTranslator<"leadOverview">,
): string | undefined {
  return item.priorityRank != null ? t("sh.pr", { rank: item.priorityRank }) : undefined;
}

// The name starts with every word the button shows, so a spoken command finds it.
function itemVisibleText(item: StatusOverviewItem, t: AppTranslator<"leadOverview">): string {
  const priorityLabel = itemPriorityLabel(item, t);
  return priorityLabel === undefined ? item.text : `${item.text}, ${priorityLabel}`;
}

function itemTitleContent({
  item,
  activity,
  history,
  t,
}: {
  readonly item: StatusOverviewItem;
  readonly activity: boolean | undefined;
  readonly history: boolean;
  readonly t: AppTranslator<"leadOverview">;
}) {
  const priorityLabel = itemPriorityLabel(item, t);
  return (
    <>
      <span className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere] hyphens-auto">
        {item.text}
      </span>{" "}
      {/* The space keeps the text and the badge separate words when read aloud. */}
      {priorityLabel !== undefined ? (
        <Badge tone="gold" className="shrink-0 rounded-full px-2 leading-none">
          {priorityLabel}
        </Badge>
      ) : null}
      {!activity &&
        item.stageNames.map((name) => (
          <span key={name} className={history ? "opacity-60" : ""}>
            <StageIcon name={name} />
          </span>
        ))}
    </>
  );
}

function useRestoreTitleFocus(
  editing: boolean,
  restoreFocusRef: RefObject<boolean>,
  triggerRef: RefObject<HTMLButtonElement | null>,
) {
  useEffect(() => {
    if (!editing && restoreFocusRef.current) {
      triggerRef.current?.focus();
      restoreFocusRef.current = false;
    }
  }, [editing, restoreFocusRef, triggerRef]);
}

interface StatusOverviewItemTitleProps {
  readonly item: StatusOverviewItem;
  readonly activity?: boolean;
  readonly editable: boolean;
  readonly reading: boolean;
  readonly editor: ActiveRecordEditor | null;
  readonly triggerRef: RefObject<HTMLButtonElement | null>;
  readonly openRecord: () => void;
  readonly onEditItemText: ActionProps["onEditItemText"];
}

export function StatusOverviewItemTitle({
  item,
  activity,
  editable,
  reading,
  editor,
  triggerRef,
  openRecord,
  onEditItemText,
}: StatusOverviewItemTitleProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const inlineEditable = editable && !!onEditItemText && item.editTarget?.focusNextStep !== true;
  const [editing, setEditing] = useState(false);
  const [previousInlineEditable, setPreviousInlineEditable] = useState(inlineEditable);
  const restoreFocusRef = useRef(false);
  if (previousInlineEditable !== inlineEditable) {
    setPreviousInlineEditable(inlineEditable);
    if (!inlineEditable) setEditing(false);
  }
  const content = itemTitleContent({
    item,
    activity,
    history: item.source === "previous",
    t,
  });
  useRestoreTitleFocus(editing, restoreFocusRef, triggerRef);
  if (editing)
    return (
      <InlineDescriptionEditor
        item={item}
        onCommit={onEditItemText}
        onFinish={(restore) => {
          restoreFocusRef.current = restore;
          setEditing(false);
        }}
      />
    );
  if (item.source === "previous")
    return <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1">{content}</span>;
  return (
    <Button
      variant="bare"
      type="button"
      ref={triggerRef}
      data-print-content="true"
      data-overview-focus={`title:${item.source}:${item.stableId ?? item.key}`}
      aria-label={t("mt.ta", {
        action: editable ? t("mt.et") : t("mt.vt"),
        text: itemVisibleText(item, t),
        week: item.source === "next" ? tc("weeks.next") : tc("weeks.current"),
      })}
      aria-expanded={!!editor || reading}
      aria-haspopup={editable && !inlineEditable ? "dialog" : undefined}
      onClick={() => {
        if (inlineEditable) setEditing(true);
        else openRecord();
      }}
      data-editable={editable}
      className="overview-record-trigger min-h-11 min-w-0 flex-1 rounded-md text-left"
    >
      <span className="flex min-w-0 flex-wrap items-center gap-1">{content}</span>
      {editable && (
        <span aria-hidden="true" className="overview-edit-cue">
          <Pencil className="overview-pencil size-4" aria-hidden="true" />
          <span>{t("mt.et")}</span>
        </span>
      )}
    </Button>
  );
}

/**
 * Closing the editor reflows its row: controls wrapped below it move back up.
 * A press that blurred the editor must land before that, so the close waits
 * until that pointer is released and its click has been dispatched. Leaving
 * the window abandons the press and closes at once.
 */
function usePressAwareFinish() {
  const pressed = useRef<number | null>(null);
  const pending = useRef<(() => void) | null>(null);
  useEffect(() => {
    const take = () => {
      const finish = pending.current;
      pending.current = null;
      pressed.current = null;
      return finish;
    };
    const down = (event: PointerEvent) => {
      pressed.current = event.pointerId;
    };
    const up = (event: PointerEvent) => {
      if (event.pointerId !== pressed.current) return;
      const finish = take();
      if (finish) window.setTimeout(finish, 0);
    };
    const abandon = () => {
      take()?.();
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    window.addEventListener("blur", abandon);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      window.removeEventListener("blur", abandon);
      pending.current = null;
    };
  }, []);
  return (finish: () => void) => {
    if (pressed.current === null) window.setTimeout(finish, 0);
    else pending.current = finish;
  };
}

function InlineDescriptionEditor({
  item,
  onCommit,
  onFinish,
}: {
  readonly item: StatusOverviewItem;
  readonly onCommit: ActionProps["onEditItemText"];
  readonly onFinish: (restore: boolean) => void;
}) {
  const t = useTranslations("leadOverview");
  const [text, setText] = useState(item.text);
  const field = useRef<HTMLTextAreaElement>(null);
  const skipBlurCommit = useRef(false);
  const finishAfterPress = usePressAwareFinish();
  useEffect(() => field.current?.focus(), []);
  // Grow with the text, and with the window when its width rewraps the text,
  // so a long description is never clipped; CSS caps the height and scrolls.
  useLayoutEffect(() => {
    const node = field.current;
    if (!node) return;
    const fit = () => {
      node.style.height = "auto";
      node.style.height = `${node.scrollHeight + node.offsetHeight - node.clientHeight}px`;
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [text]);
  const save = () => {
    if (text.trim() && text !== item.text) onCommit?.(item, text);
  };
  const commit = (restore: boolean) => {
    save();
    onFinish(restore);
  };
  return (
    <>
      <Textarea
        ref={field}
        aria-label={t("mt.eit")}
        data-overview-inline-editor=""
        value={text}
        rows={2}
        className="min-h-11 min-w-0 flex-1 resize-none overflow-y-auto text-left [max-height:50dvh]"
        onChange={(event) => setText(event.target.value)}
        onBlur={() => {
          if (skipBlurCommit.current) {
            skipBlurCommit.current = false;
            return;
          }
          save();
          finishAfterPress(() => onFinish(false));
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            skipBlurCommit.current = true;
            onFinish(true);
          } else if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            skipBlurCommit.current = true;
            commit(true);
          }
        }}
      />
      {/* Ends the editor's line so the record's other controls wrap below it. */}
      <span aria-hidden="true" className="basis-full" />
    </>
  );
}

export function EditItemDetailsAction({
  item,
  open,
}: {
  readonly item: StatusOverviewItem;
  readonly open: () => void;
}): JSX.Element {
  const t = useTranslations("leadOverview");
  return (
    <Button
      variant="bare"
      type="button"
      aria-label={t("mt.edt", { text: item.text })}
      aria-haspopup="dialog"
      data-overview-focus={`details:${item.source}:${item.stableId ?? item.key}`}
      data-overview-detail-action=""
      onClick={open}
      className="overview-record-detail-action"
    >
      <Pencil className="size-4" aria-hidden="true" />
    </Button>
  );
}
