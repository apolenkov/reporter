import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type {
  StatusOverviewRecordTarget,
  StatusOverviewUnit,
} from "../../model/status-overview-next-step/status-overview";
import type {
  EntryWriters,
  PasteLines,
  PasteStatus,
} from "../overview-record-context/overview-entry-input";
import { UnitEntryInput } from "../overview-record-context/overview-entry-input";
import type {
  StatusOverviewEditorSlot,
  StatusOverviewRecordSlot,
} from "../status-overview-activity-draft/status-overview-editor-slot";
import { TIMELINE_GRID } from "../status-overview-item-metadata/status-overview-layout";
import { useOverviewLayout } from "../week-page/overview-layout-context";

export function isEntryBlockedByStages(
  unit: StatusOverviewUnit,
  ownedStageStarts: readonly string[] | undefined,
): boolean {
  return unit.kind === "product" && unit.unstaged !== true && ownedStageStarts?.length === 0;
}

interface TimelineEntryLaneProps extends EntryWriters {
  readonly unit: StatusOverviewUnit;
  readonly source: "current" | "next";
  readonly ineligible: boolean;
  readonly editorSlot?: StatusOverviewEditorSlot | undefined;
  readonly pasteStatus?: PasteStatus | undefined;
}

function needsCurrentRecord({ unit, source, ineligible }: TimelineEntryLaneProps): boolean {
  if (ineligible || source !== "current") return false;
  return unit.kind === "product" && unit.columns.currentWeek.items.length === 0;
}

function PasteResult({ status }: { readonly status: PasteStatus }) {
  const t = useTranslations("leadOverview");
  const common = useTranslations("common");
  if (typeof status === "string") return <span>{status}</span>;
  return (
    <>
      <span>{status.message}</span>
      <Button type="button" variant="ghost" size="touch" onClick={status.remove}>
        {t("dp.removeDuplicates")}
      </Button>
      <Button type="button" variant="ghost" size="touch" onClick={status.undo}>
        {common("actions.undo")}
      </Button>
    </>
  );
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
        <p role="status" className="mt-2 text-compact font-medium text-[var(--color-primary)]">
          <PasteResult status={pasteStatus} />
        </p>
      ) : null}
      {needsCurrentItem && (
        <p id={requiredHintId} className="mt-2 text-compact text-muted-foreground max-md:sr-only">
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
      className={quiet ? "min-w-0" : "min-w-0 px-4 pt-1.5 pb-3"}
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
  readonly pasteStatusByKey?: Readonly<Record<string, PasteStatus>> | undefined;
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
  return (!props.onAddItem || ineligible) && !props.editorSlot;
}

export function StatusOverviewTimelineFooter(props: TimelineFooterProps): JSX.Element | null {
  const { unit, recordSlot } = props;
  return (
    <>
      <TimelineLanes {...props} />
      {recordSlot?.unitKey === unit.key && recordSlot.content}
    </>
  );
}

function TimelineLanes(props: TimelineFooterProps) {
  const { unit, hidePreviousColumn, onAddItem, editorSlot } = props;
  const gridClass = hidePreviousColumn ? "overview-week-grid-two-col" : TIMELINE_GRID;
  const ineligible = isEntryBlockedByStages(unit, props.ownedStageStarts);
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
