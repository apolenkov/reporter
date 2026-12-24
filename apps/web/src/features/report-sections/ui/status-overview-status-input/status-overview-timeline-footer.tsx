import { GrowingTextarea } from "@weeklyreport/ui/components/ui/growing-textarea";
import type { ChangeEvent, ClipboardEvent, CompositionEvent, JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import type {
  StatusOverviewCreateTarget,
  StatusOverviewRecordTarget,
  StatusOverviewUnit,
} from "../../model/status-overview-next-step/status-overview";
import { overviewEntryLabel, useEntryPlaceholder } from "../item-inline-editor/overview-entry-line";
import type {
  StatusOverviewEditorSlot,
  StatusOverviewRecordSlot,
} from "../status-overview-activity-draft/status-overview-editor-slot";
import { TIMELINE_GRID } from "../status-overview-item-metadata/status-overview-layout";
import { useOverviewLayout } from "../week-page/overview-layout-context";

function splitMultilinePaste(text: string): {
  readonly lines: readonly string[];
  readonly rawCount: number;
} | null {
  if (!/[\r\n]/u.test(text)) return null;
  const raw = text.split(/\r\n|\r|\n/u);
  const lines = raw.map((line) => line.trim()).filter((line) => line.length > 0);
  if (raw.length <= 1) return null;
  return { lines, rawCount: raw.length };
}

type PasteLines = (
  target: StatusOverviewCreateTarget,
  lines: readonly string[],
  rawCount: number,
) => void;

interface EntryWriters {
  readonly onAddItem: (target: StatusOverviewCreateTarget, text: string) => void;
  readonly onPasteLines?: PasteLines | undefined;
}

interface UnitEntryInputProps extends EntryWriters {
  readonly unit: StatusOverviewUnit;
  readonly source: "current" | "next";
  readonly describedBy?: string | undefined;
  readonly readOnly?: boolean;
}

interface EntryHandlersArgs extends EntryWriters {
  readonly target: StatusOverviewCreateTarget;
  readonly readOnly: boolean;
}

function entryHandlers({ target, readOnly, onAddItem, onPasteLines }: EntryHandlersArgs) {
  const begin = (text: string) => {
    if (text && !readOnly) onAddItem(target, text);
  };
  return {
    paste: (event: ClipboardEvent<HTMLTextAreaElement>) => {
      if (readOnly || !onPasteLines) return;
      const pasted = splitMultilinePaste(event.clipboardData.getData("text/plain"));
      if (!pasted) return;
      event.preventDefault();
      onPasteLines(target, pasted.lines, pasted.rawCount);
    },
    change: (event: ChangeEvent<HTMLTextAreaElement>) => {
      if (!(event.nativeEvent instanceof InputEvent && event.nativeEvent.isComposing))
        begin(event.currentTarget.value);
    },
    compositionEnd: (event: CompositionEvent<HTMLTextAreaElement>) => {
      begin(event.currentTarget.value);
    },
  };
}

export function UnitEntryInput(props: UnitEntryInputProps): JSX.Element | null {
  const { unit, source, readOnly = false } = props;
  const locale = useAppLocale();
  const placeholder = useEntryPlaceholder(source);
  if (unit.historical) return null;
  const handlers = entryHandlers({
    target: { source, unitKind: unit.kind, unitId: unit.id },
    readOnly,
    onAddItem: props.onAddItem,
    onPasteLines: props.onPasteLines,
  });
  return (
    <GrowingTextarea
      aria-label={overviewEntryLabel(unit.name, source, locale)}
      aria-describedby={props.describedBy}
      placeholder={placeholder}
      data-overview-focus={source === "current" ? `add:${unit.key}` : `add:${unit.key}:next`}
      readOnly={readOnly}
      onPaste={handlers.paste}
      onChange={handlers.change}
      onCompositionEnd={handlers.compositionEnd}
      className="min-h-11 min-w-11 rounded-md border border-[var(--color-border-strong)] bg-card px-3 py-2 text-base focus-visible:ring-1 focus-visible:ring-ring md:text-sm"
    />
  );
}

interface TimelineEntryLaneProps extends EntryWriters {
  readonly unit: StatusOverviewUnit;
  readonly source: "current" | "next";
  readonly ineligible: boolean;
  readonly editorSlot?: StatusOverviewEditorSlot | undefined;
  readonly pasteStatus?: string | undefined;
}

function needsCurrentRecord({ unit, source, ineligible }: TimelineEntryLaneProps): boolean {
  if (ineligible || source !== "current") return false;
  return unit.kind === "product" && unit.columns.currentWeek.items.length === 0;
}

function TimelineEntryStart(props: TimelineEntryLaneProps) {
  const { unit, source, pasteStatus } = props;
  const t = useTranslations("leadOverview");
  const needsCurrentItem = needsCurrentRecord(props);
  const requiredHintId = needsCurrentItem ? `${unit.key}-required-current-hint` : undefined;
  return (
    <>
      {!props.ineligible && (
        <UnitEntryInput
          unit={unit}
          source={source}
          onAddItem={props.onAddItem}
          onPasteLines={props.onPasteLines}
          describedBy={requiredHintId}
          readOnly={props.editorSlot?.mode === "create"}
        />
      )}
      {pasteStatus ? (
        <p role="status" className="mt-1 text-compact font-medium text-[var(--color-primary)]">
          {pasteStatus}
        </p>
      ) : null}
      {needsCurrentItem && (
        <p id={requiredHintId} className="mt-1.5 text-compact text-muted-foreground">
          {t("en.rh", { name: unit.name })}
        </p>
      )}
    </>
  );
}

export function TimelineEntryLane(props: TimelineEntryLaneProps): JSX.Element {
  const { unit, source, editorSlot } = props;
  const quiet = useOverviewLayout() === "week-page";
  const isEditingHere =
    editorSlot?.mode === "create" &&
    editorSlot.unitKey === unit.key &&
    editorSlot.source === source;
  return (
    <div
      data-overview-create-lane={source}
      className={quiet ? "min-w-0 pt-1.5" : "min-w-0 px-4 pt-1.5 pb-3"}
    >
      {isEditingHere ? (
        editorSlot.content
      ) : (
        <TimelineEntryStart
          unit={unit}
          source={source}
          ineligible={props.ineligible}
          editorSlot={editorSlot}
          pasteStatus={props.pasteStatus}
          onAddItem={props.onAddItem}
          onPasteLines={props.onPasteLines}
        />
      )}
    </div>
  );
}

interface TimelineFooterProps {
  readonly unit: StatusOverviewUnit;
  readonly hidePreviousColumn?: boolean | undefined;
  readonly onAddItem?: EntryWriters["onAddItem"] | undefined;
  readonly onPasteLines?: PasteLines | undefined;
  readonly pasteStatusByKey?: Readonly<Record<string, string>> | undefined;
  readonly onAddRecord?: ((target: StatusOverviewRecordTarget) => void) | undefined;
  readonly editorSlot?: StatusOverviewEditorSlot | undefined;
  readonly recordSlot?: StatusOverviewRecordSlot | undefined;
  readonly ownedStageStarts?: readonly string[] | undefined;
}

function EmptyTimeline({
  unit,
  hidePreviousColumn,
  gridClass,
}: {
  readonly unit: StatusOverviewUnit;
  readonly hidePreviousColumn: boolean | undefined;
  readonly gridClass: string;
}) {
  const t = useTranslations("leadOverview");
  return (
    <div className={gridClass}>
      {!hidePreviousColumn && <div data-overview-create-lane="previous" />}
      <div
        data-overview-create-lane="current"
        className="px-4 py-2 text-compact text-[var(--color-muted-foreground)]"
      >
        {unit.columns.currentWeek.items.length === 0 &&
          unit.columns.priorCommitments.items.length === 0 &&
          t("ln.nc")}
      </div>
      <div
        data-overview-create-lane="next"
        className="px-4 py-2 text-compact text-[var(--color-muted-foreground)]"
      >
        {unit.columns.nextWeek.items.length === 0 && t("ln.nt")}
      </div>
    </div>
  );
}

// Nothing can be added or is being edited here: the lanes only say what is empty.
function isReadingOnly(props: TimelineFooterProps, ineligible: boolean): boolean {
  return (!props.onAddItem || ineligible) && !props.editorSlot && !props.recordSlot;
}

export function StatusOverviewTimelineFooter(props: TimelineFooterProps): JSX.Element | null {
  const { unit, hidePreviousColumn, onAddItem, editorSlot, recordSlot } = props;
  if (recordSlot?.unitKey === unit.key)
    return <div className="min-w-0 px-3 py-2">{recordSlot.content}</div>;
  const gridClass = hidePreviousColumn ? "overview-week-grid-two-col" : TIMELINE_GRID;
  const ineligible = unit.kind === "product" && props.ownedStageStarts?.length === 0;
  if (isReadingOnly(props, ineligible))
    return (
      <EmptyTimeline unit={unit} hidePreviousColumn={hidePreviousColumn} gridClass={gridClass} />
    );
  if (unit.historical) return null;
  return (
    <div className={gridClass}>
      {!hidePreviousColumn && <div data-overview-create-lane="previous" />}
      {onAddItem &&
        (["current", "next"] as const).map((source) => (
          <TimelineEntryLane
            key={source}
            unit={unit}
            source={source}
            ineligible={ineligible}
            editorSlot={editorSlot}
            pasteStatus={props.pasteStatusByKey?.[`${unit.key}:${source}`]}
            onAddItem={onAddItem}
            onPasteLines={props.onPasteLines}
          />
        ))}
    </div>
  );
}
