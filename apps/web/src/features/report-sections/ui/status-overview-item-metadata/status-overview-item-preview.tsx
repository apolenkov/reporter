import { Button } from "@weeklyreport/ui/components/ui/button";
import { Popover, PopoverAnchor } from "@weeklyreport/ui/components/ui/popover";
import { MessageSquare } from "lucide-react";
import {
  type Dispatch,
  type JSX,
  type RefObject,
  type SetStateAction,
  useContext,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { reviewRecordAnchor } from "../../../../shared/ui/feedback/review-record-focus";
import { overviewMoveReason } from "../../model/lead-submit-readiness/overview-move-reason";
import {
  type ActiveRecordEditor,
  OverviewRecordContext,
  OverviewUnitCollapsed,
  OverviewVisibleWeek,
} from "../overview-record-context/overview-record-context";
import { moveShortcut } from "../overview-record-context/overview-record-shortcut";
import { OverviewRecordPanel } from "../overview-record-panel/overview-record-panel";
import {
  ReadOnlyPanel,
  RecordDiscussion,
} from "../overview-record-panel/overview-record-secondary";
import { type ActionProps } from "../status-overview-inline-item-editor/status-overview-item-actions";
import { StatusControl } from "../status-overview-outcome-audit/status-overview-status-control";
import { StatusInput } from "../status-overview-status-input/status-overview-status-input";
import { VerdictRail } from "../status-overview-status-input/status-overview-verdict-controls";
import { useOverviewStatusInput } from "../use-item-reply-composer/use-overview-status-input";
import { PlannedMark, UnansweredMark } from "../week-page/planned-mark";
import { RecordConfirmation, RecordLineNotes } from "./status-overview-item-metadata";
import { EditItemDetailsAction, StatusOverviewItemTitle } from "./status-overview-item-title";
import { useFullWidthTitle } from "./use-full-width-title";

const idleSubscribe = () => () => undefined;

interface RecordLineState {
  readonly editor: ActiveRecordEditor | null;
  readonly submitted: boolean;
  readonly dirty: boolean;
  readonly reading: boolean;
  readonly setReading: Dispatch<SetStateAction<boolean>>;
  readonly discussion: boolean;
  readonly setDiscussion: Dispatch<SetStateAction<boolean>>;
  readonly discussionOrigin: RefObject<HTMLElement | null>;
  readonly trigger: RefObject<HTMLButtonElement | null>;
  readonly commentsId: string;
  readonly editable: boolean;
  readonly openRecord: () => void;
  readonly openDiscussion: () => void;
  readonly moveReason: string | undefined;
}

function useRecordEditor(item: ActionProps["item"]) {
  const { active, submitted } = useContext(OverviewRecordContext);
  const editor = active?.source === item.source && active.id === item.recordId ? active : null;
  const dirty = useSyncExternalStore(
    editor?.store.subscribe ?? idleSubscribe,
    () => editor?.store.isDirty() ?? false,
    () => false,
  );
  return { editor, submitted, dirty };
}

function useRecordPanels() {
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

function useRecordLine(props: ActionProps): RecordLineState {
  const { item, onEditItem, onEditItemText } = props;
  const locale = useAppLocale();
  const record = useRecordEditor(item);
  const panels = useRecordPanels();
  const editable =
    !!item.editTarget && (!!onEditItem || !!onEditItemText || !!record.editor) && !record.submitted;
  function openRecord() {
    if (editable) onEditItem?.(item.editTarget);
    else panels.setReading(true);
  }
  return {
    ...record,
    ...panels,
    editable,
    openRecord,
    moveReason: overviewMoveReason(item, props.occupied ?? false, locale),
  };
}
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

function RecordStatus({
  actions,
  line,
  flow,
}: LineProps & { readonly flow: ReturnType<typeof useOverviewStatusInput> }) {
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

function RecordControls({ actions, line }: LineProps) {
  const { item } = actions;
  return (
    <>
      {line.editable && actions.onEditItem && !line.reading && (
        <EditItemDetailsAction item={item} open={line.openRecord} />
      )}
      {hasDiscussion(item) && <DiscussionButton actions={actions} line={line} />}
      <RecordConfirmation item={item} onClarify={actions.onClarify} />
    </>
  );
}

function RecordLineBody({ actions, line }: LineProps) {
  const { item } = actions;
  const flow = useOverviewStatusInput(item, actions.onSetStatus);
  const below = useFullWidthTitle(line.trigger);
  const controls = <RecordControls key="controls" actions={actions} line={line} />;
  return (
    <>
      <RecordStatus actions={actions} line={line} flow={flow} />
      {below && controls}
      <StatusOverviewItemTitle
        item={item}
        activity={actions.activity ?? false}
        editable={line.editable}
        reading={line.reading}
        editor={line.editor}
        triggerRef={line.trigger}
        openRecord={line.openRecord}
        onEditItemText={actions.onEditItemText}
      />
      {!below && controls}
      {item.source === "current" && <StatusInput item={item} flow={flow} />}
      <RecordLineNotes item={item} dirty={line.dirty} onRestorePlan={actions.onRestorePlan} />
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
