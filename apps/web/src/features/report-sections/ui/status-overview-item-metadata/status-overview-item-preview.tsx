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
import { OutcomeAudit } from "../status-overview-outcome-audit/status-overview-outcome-audit";
import { StatusControl } from "../status-overview-outcome-audit/status-overview-status-control";
import { StatusInput } from "../status-overview-status-input/status-overview-status-input";
import { VerdictRail } from "../status-overview-status-input/status-overview-verdict-controls";
import { useOverviewStatusInput } from "../use-item-reply-composer/use-overview-status-input";
import { WeekChangesLine } from "../week-changes/week-changes-line";
import { PlannedMark, UnansweredMark } from "../week-page/planned-mark";
import { ResolutionNote } from "./status-overview-item-metadata";
import { EditItemDetailsAction, StatusOverviewItemTitle } from "./status-overview-item-title";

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

function useRecordLine(props: ActionProps): RecordLineState {
  const { item, onEditItem, onEditItemText } = props;
  const locale = useAppLocale();
  const { active, submitted } = useContext(OverviewRecordContext);
  const editor = active?.source === item.source && active.id === item.recordId ? active : null;
  const dirty = useSyncExternalStore(
    editor?.store.subscribe ?? idleSubscribe,
    () => editor?.store.isDirty() ?? false,
    () => false,
  );
  const [reading, setReading] = useState(false);
  const [discussion, setDiscussion] = useState(false);
  const discussionOrigin = useRef<HTMLElement | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const commentsId = useId();
  const editable =
    !!item.editTarget && (!!onEditItem || !!onEditItemText || !!editor) && !submitted;
  function openRecord() {
    if (editable) onEditItem?.(item.editTarget);
    else setReading(true);
  }
  function openDiscussion() {
    discussionOrigin.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setDiscussion(true);
  }
  return {
    editor,
    submitted,
    dirty,
    reading,
    setReading,
    discussion,
    setDiscussion,
    discussionOrigin,
    trigger,
    commentsId,
    editable,
    openRecord,
    openDiscussion,
    moveReason: overviewMoveReason(item, props.occupied ?? false, locale),
  };
}
type LineProps = ActionProps & { line: RecordLineState };

function RecordStatus(props: LineProps) {
  const { item, line, onSetStatus } = props;
  const flow = useOverviewStatusInput(item, onSetStatus);
  if (item.source === "next") return <PlannedMark />;
  if (item.source === "previous" && item.verdict === "pending") {
    if (!props.onVerdict) return <UnansweredMark />;
    return (
      <VerdictRail
        item={item}
        onVerdict={props.onVerdict}
        onDecided={() => line.trigger.current?.focus()}
      />
    );
  }
  return (
    <>
      <StatusControl
        item={item}
        onSetStatus={onSetStatus ? flow.choose : undefined}
        onConfirmItem={props.onConfirmItem}
        onResolvePlan={props.onResolvePlan}
        onMoveItem={props.onMoveItem}
        moveReason={line.moveReason}
        lockReason={flow.lockReason}
      />
      <StatusInput item={item} flow={flow} />
    </>
  );
}
function RecordLine(props: LineProps) {
  const t = useTranslations("leadOverview");
  const { item, line } = props;
  const history = item.source === "previous";
  const hasDiscussion = item.comments.length > 0 && !history;
  return (
    <PopoverAnchor asChild>
      <div
        role="group"
        tabIndex={-1}
        data-overview-item-preview=""
        data-open={!!line.editor || line.reading}
        data-overview-answers={history && item.verdict === "pending" && !!props.onVerdict}
        aria-label={
          history && item.verdict === "pending" ? t("mt.pl", { text: item.text }) : undefined
        }
        id={
          item.recordId && hasDiscussion && !item.editTarget?.focusNextStep
            ? reviewRecordAnchor("item", item.recordId)
            : undefined
        }
        className="overview-record relative flex min-h-[var(--touch-target-min)] min-w-0 flex-wrap items-center gap-1 rounded-md text-sm data-[open=true]:ring-1 data-[open=true]:ring-ring"
        onPointerUp={(event) => {
          if (event.target === event.currentTarget && line.editable) line.trigger.current?.click();
        }}
        onKeyDown={(event) => moveShortcut(props, event, t)}
      >
        <RecordStatus {...props} />
        <StatusOverviewItemTitle
          item={item}
          activity={props.activity ?? false}
          editable={line.editable}
          reading={line.reading}
          editor={line.editor}
          triggerRef={line.trigger}
          openRecord={line.openRecord}
          onEditItemText={props.onEditItemText}
        />
        {line.editable && props.onEditItem && !line.reading && (
          <EditItemDetailsAction item={item} open={line.openRecord} />
        )}
        {hasDiscussion && (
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
        )}
        <RecordLineNotes {...props} line={line} />
      </div>
    </PopoverAnchor>
  );
}

function RecordLineNotes({ item, line, onRestorePlan, onClarify }: LineProps) {
  const t = useTranslations("leadOverview");
  const tg = useTranslations("guided");
  return (
    <>
      {item.source === "current" && item.weekChanges && item.weekChanges.length > 0 ? (
        <WeekChangesLine changes={item.weekChanges} />
      ) : null}
      {line.dirty && <span className="text-compact text-muted-foreground">{t("mt.ns")}</span>}
      {item.source !== "next" && item.workflowStatus === "paused" && item.pausedReason && (
        <p className="basis-full break-words text-compact text-muted-foreground">
          {item.pausedReason}
        </p>
      )}
      {item.needsConfirmation && <span>{t("mt.ns2")}</span>}
      {item.needsConfirmation && onClarify && (
        <Button
          variant="outline"
          size="sm"
          type="button"
          data-overview-focus={`clarify:${item.source}:${item.stableId ?? item.key}`}
          aria-label={tg("preview.clarifyLabel", { text: item.text })}
          onClick={() => onClarify(item)}
        >
          {tg("preview.clarify")}
        </Button>
      )}
      {item.source !== "next" && (
        <>
          <ResolutionNote item={item} />
          <OutcomeAudit item={item} />
        </>
      )}
      {item.canRestore && onRestorePlan && (
        <Button
          variant="bare"
          data-overview-focus={`restore:${item.source}:${item.stableId ?? item.key}`}
          onClick={() => onRestorePlan(item, `restore:${item.source}:${item.stableId ?? item.key}`)}
        >
          {t("mt.rs")}
        </Button>
      )}
    </>
  );
}

function RecordPreview(props: ActionProps) {
  const line = useRecordLine(props);
  const collapsed = useContext(OverviewUnitCollapsed);
  const week = useContext(OverviewVisibleWeek);
  const visible = !collapsed && (!week || week === props.item.source);
  return (
    <Popover open={visible && (!!line.editor || line.reading)} modal={false}>
      <RecordLine {...props} line={line} />
      {visible && line.editor && (
        <OverviewRecordPanel
          item={props.item}
          editor={line.editor}
          owned={props.ownedStages ?? []}
          trigger={line.trigger}
          discussion={line.discussion}
          openDiscussion={line.openDiscussion}
          occupied={props.occupied ?? false}
          published={props.published ?? false}
          moveReason={line.moveReason}
        />
      )}
      {visible && line.reading && (
        <ReadOnlyPanel {...line} item={props.item} closePanel={() => line.setReading(false)} />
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
