import { GrowingTextarea } from "@weeklyreport/ui/components/ui/growing-textarea";
import type { JSX } from "react";

import type {
  StatusOverviewCreateTarget,
  StatusOverviewRecordTarget,
  StatusOverviewUnit,
} from "../../model/status-overview-next-step/status-overview";
import { entryPlaceholder, overviewEntryLabel } from "../item-inline-editor/overview-entry-line";
import type {
  StatusOverviewEditorSlot,
  StatusOverviewRecordSlot,
} from "../status-overview-activity-draft/status-overview-editor-slot";
import { TIMELINE_GRID } from "../status-overview-item-metadata/status-overview-layout";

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

export function UnitEntryInput({
  unit,
  source,
  onAddItem,
  onPasteLines,
  readOnly = false,
}: {
  readonly unit: StatusOverviewUnit;
  readonly source: "current" | "next";
  readonly onAddItem: (target: StatusOverviewCreateTarget, text: string) => void;
  readonly onPasteLines?:
    | ((target: StatusOverviewCreateTarget, lines: readonly string[], rawCount: number) => void)
    | undefined;
  readonly readOnly?: boolean;
}): JSX.Element | null {
  if (unit.historical) return null;
  const target: StatusOverviewCreateTarget = { source, unitKind: unit.kind, unitId: unit.id };
  const begin = (text: string) => {
    if (text && !readOnly) onAddItem(target, text);
  };
  return (
    <GrowingTextarea
      aria-label={overviewEntryLabel(unit.name, source)}
      placeholder={entryPlaceholder(source)}
      data-overview-focus={source === "current" ? `add:${unit.key}` : `add:${unit.key}:next`}
      readOnly={readOnly}
      onPaste={(event) => {
        if (readOnly || !onPasteLines) return;
        const pasted = splitMultilinePaste(event.clipboardData.getData("text/plain"));
        if (!pasted) return;
        event.preventDefault();
        onPasteLines(target, pasted.lines, pasted.rawCount);
      }}
      onChange={(event) => {
        if (!(event.nativeEvent instanceof InputEvent && event.nativeEvent.isComposing))
          begin(event.currentTarget.value);
      }}
      onCompositionEnd={(event) => begin(event.currentTarget.value)}
      className="min-h-11 min-w-11 rounded-md border border-[var(--color-border-strong)] bg-card px-3 py-2 text-sm focus-visible:ring-1 focus-visible:ring-ring"
    />
  );
}

function TimelineEntryLane({
  unit,
  source,
  ineligible,
  editorSlot,
  pasteStatus,
  onAddItem,
  onPasteLines,
}: {
  readonly unit: StatusOverviewUnit;
  readonly source: "current" | "next";
  readonly ineligible: boolean;
  readonly editorSlot?: StatusOverviewEditorSlot | undefined;
  readonly pasteStatus?: string | undefined;
  readonly onAddItem: (target: StatusOverviewCreateTarget, text: string) => void;
  readonly onPasteLines?:
    | ((target: StatusOverviewCreateTarget, lines: readonly string[], rawCount: number) => void)
    | undefined;
}) {
  const isEditingHere =
    editorSlot?.mode === "create" &&
    editorSlot.unitKey === unit.key &&
    editorSlot.source === source;
  return (
    <div
      data-overview-create-lane={source}
      className="min-w-0 px-3 py-2 first:md:border-l-0 md:border-l md:border-[var(--color-border-subtle)]"
    >
      {isEditingHere ? (
        editorSlot.content
      ) : (
        <>
          {!ineligible && (
            <UnitEntryInput
              unit={unit}
              source={source}
              onAddItem={onAddItem}
              onPasteLines={onPasteLines}
              readOnly={editorSlot?.mode === "create"}
            />
          )}
          {pasteStatus ? (
            <p role="status" className="mt-1 text-xs font-medium text-[var(--color-primary)]">
              {pasteStatus}
            </p>
          ) : null}
          {!ineligible &&
            source === "current" &&
            unit.kind === "product" &&
            unit.columns.currentWeek.items.length === 0 && (
              <span className="text-xs text-muted-foreground">needed to submit</span>
            )}
        </>
      )}
    </div>
  );
}

export function StatusOverviewTimelineFooter({
  unit,
  hidePreviousColumn,
  onAddItem,
  onPasteLines,
  pasteStatusByKey,
  editorSlot,
  recordSlot,
  ownedStageStarts,
}: {
  readonly unit: StatusOverviewUnit;
  readonly hidePreviousColumn?: boolean | undefined;
  readonly onAddItem?: ((target: StatusOverviewCreateTarget, text: string) => void) | undefined;
  readonly onPasteLines?:
    | ((target: StatusOverviewCreateTarget, lines: readonly string[], rawCount: number) => void)
    | undefined;
  readonly pasteStatusByKey?: Readonly<Record<string, string>> | undefined;
  readonly onAddRecord?: ((target: StatusOverviewRecordTarget) => void) | undefined;
  readonly editorSlot?: StatusOverviewEditorSlot | undefined;
  readonly recordSlot?: StatusOverviewRecordSlot | undefined;
  readonly ownedStageStarts?: readonly string[] | undefined;
}): JSX.Element | null {
  if (recordSlot?.unitKey === unit.key)
    return <div className="min-w-0 px-3 py-2">{recordSlot.content}</div>;
  const gridClass = hidePreviousColumn ? "overview-week-grid-two-col" : TIMELINE_GRID;
  const ineligible = unit.kind === "product" && ownedStageStarts?.length === 0;
  if ((!onAddItem || ineligible) && !editorSlot && !recordSlot)
    return (
      <div className={gridClass}>
        {!hidePreviousColumn && <div data-overview-create-lane="previous" />}
        <div data-overview-create-lane="current">
          {unit.columns.currentWeek.items.length === 0 &&
            unit.columns.priorCommitments.items.length === 0 &&
            "No update this week."}
        </div>
        <div data-overview-create-lane="next">
          {unit.columns.nextWeek.items.length === 0 && "Nothing planned."}
        </div>
      </div>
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
            pasteStatus={pasteStatusByKey?.[`${unit.key}:${source}`]}
            onAddItem={onAddItem}
            onPasteLines={onPasteLines}
          />
        ))}
    </div>
  );
}
