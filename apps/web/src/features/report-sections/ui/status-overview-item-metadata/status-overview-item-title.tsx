import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Pencil } from "lucide-react";
import { type JSX, type RefObject, useEffect, useRef, useState } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import { InlineDescriptionEditor } from "../item-inline-editor/inline-description-editor";
import type { ActiveRecordEditor } from "../overview-record-context/overview-record-context";
import { StageIcon } from "../overview-record-context/overview-stages";
import type { ActionProps } from "../status-overview-inline-item-editor/status-overview-item-actions";
import { QUIET_UNDERLINE, useStageDescription, WeekItemText } from "../week-page/week-columns";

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

interface TitleContentInput {
  readonly item: StatusOverviewItem;
  readonly activity: boolean | undefined;
  readonly editable: boolean;
  readonly t: AppTranslator<"leadOverview">;
}

interface TitleContent {
  readonly stages: ReturnType<typeof useStageDescription>;
  readonly content: JSX.Element;
  readonly lineClassName: string;
  readonly showsCue: boolean;
}

function itemTitleContent(props: TitleContentInput): JSX.Element {
  const priorityLabel = itemPriorityLabel(props.item, props.t);
  return (
    <>
      <span className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere] hyphens-auto">
        {props.item.text}
      </span>{" "}
      {/* The space keeps the text and the badge separate words when read aloud. */}
      {priorityLabel !== undefined ? (
        <Badge tone="gold" className="shrink-0 rounded-full px-2 leading-none">
          {priorityLabel}
        </Badge>
      ) : null}
      {!props.activity && props.item.stageNames.map((name) => <StageIcon key={name} name={name} />)}
    </>
  );
}

const TITLE_LINE = "flex min-w-0 flex-wrap items-center gap-1";

function useTitleContent(props: TitleContentInput): TitleContent {
  const stages = useStageDescription(props.item, props.activity);
  const content = stages.quiet ? (
    <WeekItemText text={props.item.text} priority={itemPriorityLabel(props.item, props.t)} />
  ) : (
    itemTitleContent(props)
  );
  return {
    stages,
    content,
    lineClassName: stages.quiet ? `${TITLE_LINE} ${QUIET_UNDERLINE}` : TITLE_LINE,
    showsCue: props.editable && !stages.quiet,
  };
}

function EditCue() {
  const t = useTranslations("leadOverview");
  return (
    <span aria-hidden="true" className="overview-edit-cue">
      <Pencil className="overview-pencil size-4" aria-hidden="true" />
      <span>{t("mt.et")}</span>
    </span>
  );
}

function useTitleEditingState(
  inlineEditable: boolean,
): readonly [boolean, (editing: boolean) => void] {
  const [editing, setEditing] = useState(false);
  const [previousInlineEditable, setPreviousInlineEditable] = useState(inlineEditable);
  if (previousInlineEditable !== inlineEditable) {
    setPreviousInlineEditable(inlineEditable);
    if (!inlineEditable) setEditing(false);
  }
  return [editing, setEditing];
}

interface TitleStateProps {
  readonly item: StatusOverviewItem;
  readonly activity: boolean | undefined;
  readonly editable: boolean;
  readonly triggerRef: RefObject<HTMLButtonElement | null>;
  readonly onEditItemText: ActionProps["onEditItemText"];
}

interface TitleState {
  readonly inlineEditable: boolean;
  readonly editing: boolean;
  readonly setEditing: (editing: boolean) => void;
  readonly setRestoreFocus: (restore: boolean) => void;
  readonly title: TitleContent;
}

function useTitleState(props: TitleStateProps): TitleState {
  const { item, activity, editable, triggerRef, onEditItemText } = props;
  const t = useTranslations("leadOverview");
  const inlineEditable = editable && !!onEditItemText && item.editTarget?.focusNextStep !== true;
  const [editing, setEditing] = useTitleEditingState(inlineEditable);
  const restoreFocusRef = useRef(false);
  const title = useTitleContent({ item, activity, editable, t });
  const setRestoreFocus = (restore: boolean) => {
    restoreFocusRef.current = restore;
  };
  useEffect(() => {
    if (!editing && restoreFocusRef.current) {
      triggerRef.current?.focus();
      restoreFocusRef.current = false;
    }
  }, [editing, restoreFocusRef, triggerRef]);
  return { inlineEditable, editing, setEditing, setRestoreFocus, title };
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

interface TitleAriaLabelProps {
  readonly item: StatusOverviewItem;
  readonly editable: boolean;
  readonly t: AppTranslator<"leadOverview">;
  readonly tc: AppTranslator<"common">;
}

function titleAriaLabel(props: TitleAriaLabelProps): string {
  return props.t("mt.ta", {
    action: props.editable ? props.t("mt.et") : props.t("mt.vt"),
    text: itemVisibleText(props.item, props.t),
    week: props.item.source === "next" ? props.tc("weeks.next") : props.tc("weeks.current"),
  });
}

function activateTitle(state: TitleState, openRecord: () => void): void {
  if (state.inlineEditable) state.setEditing(true);
  else openRecord();
}

interface TitleButtonProps {
  readonly input: StatusOverviewItemTitleProps;
  readonly state: TitleState;
}

function TitleButton({ input, state }: TitleButtonProps): JSX.Element {
  const { item, editable, reading, editor, triggerRef, openRecord } = input;
  const { stages, content, lineClassName, showsCue } = state.title;
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  return (
    <>
      <Button
        variant="bare"
        type="button"
        ref={triggerRef}
        data-print-content="true"
        data-overview-focus={`title:${item.source}:${item.stableId ?? item.key}`}
        aria-label={titleAriaLabel({ item, editable, t, tc })}
        aria-expanded={!!editor || reading}
        aria-haspopup={editable && !state.inlineEditable ? "dialog" : undefined}
        onClick={() => {
          activateTitle(state, openRecord);
        }}
        data-editable={editable}
        aria-describedby={stages.id}
        className="overview-record-trigger min-h-11 min-w-0 flex-1 rounded-md text-left"
      >
        <span className={lineClassName}>{content}</span>
        {showsCue && <EditCue />}
      </Button>
      {stages.node}
    </>
  );
}

interface PreviousSourceTitleProps {
  readonly title: TitleContent;
}

function PreviousSourceTitle({ title }: PreviousSourceTitleProps): JSX.Element {
  return (
    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
      {title.content}
      {title.stages.node}
    </span>
  );
}

export function StatusOverviewItemTitle(props: StatusOverviewItemTitleProps): JSX.Element {
  const { item, onEditItemText } = props;
  const state = useTitleState({
    item,
    activity: props.activity,
    editable: props.editable,
    triggerRef: props.triggerRef,
    onEditItemText,
  });
  if (state.editing)
    return (
      <InlineDescriptionEditor
        item={item}
        onCommit={onEditItemText}
        onFinish={(restore) => {
          state.setRestoreFocus(restore);
          state.setEditing(false);
        }}
      />
    );
  if (item.source === "previous") return <PreviousSourceTitle title={state.title} />;
  return <TitleButton input={props} state={state} />;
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
