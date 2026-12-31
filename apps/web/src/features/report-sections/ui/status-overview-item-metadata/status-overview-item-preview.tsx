import { Button } from "@weeklyreport/ui/components/ui/button";
import { Popover, PopoverAnchor } from "@weeklyreport/ui/components/ui/popover";
import { MessageSquare } from "lucide-react";
import { type JSX, useContext } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { usePhone } from "../../../../shared/hooks/viewport/use-phone";
import { reviewRecordAnchor } from "../../../../shared/ui/feedback/review-record-focus";
import {
  type ActiveRecordEditor,
  OverviewUnitCollapsed,
  OverviewVisibleWeek,
} from "../overview-record-context/overview-record-context";
import { moveShortcut } from "../overview-record-context/overview-record-shortcut";
import { OverviewRecordPanel } from "../overview-record-panel/overview-record-panel";
import {
  ReadOnlyPanel,
  RecordDiscussion,
} from "../overview-record-panel/overview-record-secondary";
import { PhoneRecordRow, PhoneRecordStatus } from "../phone/phone-record-row";
import type { ActionProps } from "../status-overview-inline-item-editor/status-overview-item-actions";
import { OutcomeAudit } from "../status-overview-outcome-audit/status-overview-outcome-audit";
import { StatusControl } from "../status-overview-outcome-audit/status-overview-status-control";
import { StatusInput } from "../status-overview-status-input/status-overview-status-input";
import { VerdictRail } from "../status-overview-status-input/status-overview-verdict-controls";
import { useOverviewStatusInput } from "../use-item-reply-composer/use-overview-status-input";
import { useOverviewLayout } from "../week-page/overview-layout-context";
import { PlannedMark, UnansweredMark } from "../week-page/planned-mark";
import { RecordConfirmation, RecordLineNotes, WeekItemRow } from "./status-overview-item-metadata";
import { EditItemDetailsAction, StatusOverviewItemTitle } from "./status-overview-item-title";
import { type RecordLineState, useRecordLine } from "./use-record-line";
import { DeleteRecord, MoveRecord } from "./week-record-actions";

interface LineProps {
  readonly actions: ActionProps;
  readonly line: RecordLineState;
}

function PendingVerdict({ actions: { item, onVerdict }, line }: LineProps) {
  if (!onVerdict) return <UnansweredMark />;
  return (
    <VerdictRail
      item={item}
      onVerdict={onVerdict}
      onDecided={() => line.trigger.current?.focus()}
    />
  );
}

function RecordStatus(
  props: ToolProps & { readonly flow: ReturnType<typeof useOverviewStatusInput> },
) {
  const { actions, line, flow } = props;
  const { item, onSetStatus } = actions;
  if (item.source === "next") return <PlannedMark />;
  if (item.source === "previous" && item.verdict === "pending") {
    return <PendingVerdict actions={actions} line={line} />;
  }
  return (
    <StatusControl
      item={item}
      onSetStatus={onSetStatus ? flow.choose : undefined}
      onConfirmItem={actions.onConfirmItem}
      onResolvePlan={actions.onResolvePlan}
      onMoveItem={actions.onMoveItem}
      moveReason={line.moveReason}
      lockReason={flow.lockReason}
      moveInToolbar={props.moveInToolbar}
    />
  );
}

function hasDiscussion(item: ActionProps["item"]): boolean {
  return item.comments.length > 0 && item.source !== "previous";
}

function discussionAnchor(item: ActionProps["item"]): string | undefined {
  return item.recordId && hasDiscussion(item) && !item.editTarget?.focusNextStep
    ? reviewRecordAnchor("item", item.recordId)
    : undefined;
}

function DiscussionButton({ actions: { item }, line }: LineProps) {
  const t = useTranslations("leadOverview");
  return (
    <Button
      variant="bare"
      aria-label={t("mt.dc", { text: item.text, count: item.comments.length })}
      data-review-discussion=""
      aria-controls={line.commentsId}
      aria-haspopup="dialog"
      aria-expanded={line.discussion}
      onClick={line.openDiscussion}
      className="flex min-h-11 items-center gap-1"
    >
      <MessageSquare className="size-4" />
      {item.comments.length}
    </Button>
  );
}

function RecordEdit({ actions, line }: LineProps) {
  const visible = line.editable && !!actions.onEditItem && !line.reading;
  if (line.reserveEdit && !line.reading)
    return (
      <span
        aria-hidden="true"
        data-reserved-edit=""
        className="overview-record-detail-action invisible"
      />
    );
  if (!visible) return null;
  return <EditItemDetailsAction item={actions.item} open={line.openRecord} />;
}

function RecordControls({ actions, line, status }: LineProps & { readonly status?: JSX.Element }) {
  const { item } = actions;
  const confirmation = (
    <RecordConfirmation
      item={item}
      onClarify={actions.onClarify}
      compact={!!status && actions.editable === true}
    />
  );
  const discussion = !status && !line.reading && !line.suspended && hasDiscussion(item) && (
    <DiscussionButton actions={actions} line={line} />
  );
  return (
    <>
      {status ? confirmation : <RecordEdit actions={actions} line={line} />}
      {discussion}
      {status ?? confirmation}
    </>
  );
}

type ToolProps = LineProps & { readonly moveInToolbar: boolean };

function WeekRecordTools({ actions, line, moveInToolbar }: ToolProps) {
  const { item, onMoveItem } = actions;
  if (item.source === "previous" || line.reading) return null;
  if (line.suspended)
    return (
      <span hidden>
        <RecordEdit actions={actions} line={line} />
      </span>
    );
  return (
    <div className="week-record-tools">
      <RecordEdit actions={actions} line={line} />
      {moveInToolbar && <MoveRecord item={item} onMoveItem={onMoveItem} />}
      {hasDiscussion(item) && <DiscussionButton actions={actions} line={line} />}
      {item.source === "current" && <OutcomeAudit item={item} compact />}
      {line.editable && <DeleteRecord item={item} published={!!actions.published} />}
    </div>
  );
}

function RecordTitle({ actions, line }: LineProps) {
  return (
    <StatusOverviewItemTitle
      item={actions.item}
      activity={actions.activity ?? false}
      editable={line.editable}
      reading={line.reading}
      editor={line.editor}
      triggerRef={line.trigger}
      openRecord={line.openRecord}
      onEditItemText={actions.onEditItemText}
    />
  );
}

function RecordLineBody(props: LineProps) {
  const weekly = useOverviewLayout() === "week-page";
  if (usePhone() && weekly) return <PhoneRecordBody {...props} />;
  return <WideRecordLine {...props} weekly={weekly} />;
}

function PhoneRecordBody(props: LineProps) {
  const { item, onVerdict, onRestorePlan } = props.actions;
  if (item.source !== "previous")
    return <PhoneRecordRow {...props} triggerRef={props.line.trigger} />;
  if (item.verdict !== "pending" || onVerdict) return <WideRecordLine {...props} weekly />;
  return (
    <div className="grid w-full min-w-0 gap-0.5 wrap-anywhere">
      <RecordTitle {...props} />
      <RecordLineNotes item={item} dirty={props.line.dirty} onRestorePlan={onRestorePlan} />
      <PhoneRecordStatus item={item} dirty={false} />
    </div>
  );
}

function canMove({ actions, line }: LineProps, lock: string | null) {
  return actions.item.source !== "previous" && !!actions.onMoveItem && !line.moveReason && !lock;
}

function WideRecordLine({ weekly, ...props }: LineProps & { readonly weekly: boolean }) {
  const { item, onSetStatus, onRestorePlan } = props.actions;
  const flow = useOverviewStatusInput(item, onSetStatus);
  const moveInToolbar = weekly && canMove(props, flow.lockReason);
  const status = <RecordStatus {...props} flow={flow} moveInToolbar={moveInToolbar} />;
  const title = <RecordTitle {...props} />;
  const input = item.source === "current" && <StatusInput item={item} flow={flow} />;
  const notes = (
    <RecordLineNotes item={item} dirty={props.line.dirty} onRestorePlan={onRestorePlan} />
  );
  if (!weekly)
    return (
      <>
        {status}
        {title}
        <RecordControls {...props} />
        {input}
        {notes}
      </>
    );
  const controls = <RecordControls {...props} status={status} />;
  return (
    <>
      <WeekItemRow {...{ item, title, notes, controls }} />
      <WeekRecordTools {...props} moveInToolbar={moveInToolbar} />
      {input}
    </>
  );
}

const RECORD_LINE_CLASS =
  "overview-record relative flex min-h-[var(--touch-target-min)] min-w-0 flex-wrap items-center gap-2 rounded-md text-sm data-[open=true]:ring-1 data-[open=true]:ring-ring";

function RecordLine({ actions, line }: LineProps) {
  const t = useTranslations("leadOverview");
  const { item } = actions;
  const pending = item.source === "previous" && item.verdict === "pending";
  return (
    <PopoverAnchor asChild>
      <div
        role="group"
        tabIndex={-1}
        data-overview-item-preview=""
        data-open={!!line.editor || line.reading}
        data-overview-answers={pending && !!actions.onVerdict}
        aria-label={pending ? t("mt.pl", { text: item.text }) : undefined}
        id={discussionAnchor(item)}
        className={RECORD_LINE_CLASS}
        onPointerUp={(event) => {
          if (event.target === event.currentTarget && line.editable) line.trigger.current?.click();
        }}
        onKeyDown={(event) => {
          moveShortcut({ ...actions, line }, event, t);
        }}
      >
        <RecordLineBody actions={actions} line={line} />
      </div>
    </PopoverAnchor>
  );
}

function EditorPanel({
  actions,
  line,
  editor,
}: LineProps & { readonly editor: ActiveRecordEditor }) {
  return (
    <OverviewRecordPanel
      item={actions.item}
      editor={editor}
      owned={actions.ownedStages ?? []}
      trigger={line.trigger}
      discussion={line.discussion}
      openDiscussion={line.openDiscussion}
      occupied={actions.occupied ?? false}
      published={actions.published ?? false}
      moveReason={line.moveReason}
    />
  );
}

function RecordPreview(props: ActionProps) {
  const line = useRecordLine(props);
  const collapsed = useContext(OverviewUnitCollapsed);
  const week = useContext(OverviewVisibleWeek);
  const visible = !collapsed && (!week || week === props.item.source);
  return (
    <Popover open={visible && (!!line.editor || line.reading)} modal={false}>
      <RecordLine actions={props} line={line} />
      {visible && line.editor && <EditorPanel actions={props} line={line} editor={line.editor} />}
      {visible && line.reading && (
        <ReadOnlyPanel
          {...line}
          item={props.item}
          closePanel={() => {
            line.setReading(false);
          }}
        />
      )}
      {visible && line.discussion && (
        <RecordDiscussion
          item={props.item}
          id={line.commentsId}
          origin={line.discussionOrigin}
          setDiscussion={line.setDiscussion}
        />
      )}
    </Popover>
  );
}

export function StatusOverviewItemPreview(props: ActionProps): JSX.Element {
  return (
    <RecordPreview
      key={`${props.item.source}:${props.item.stableId ?? props.item.key}`}
      {...props}
    />
  );
}
