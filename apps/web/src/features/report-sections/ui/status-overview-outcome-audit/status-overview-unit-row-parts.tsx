import { type JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import type { StatusOverviewLineageRow } from "../../model/stage-ownership/status-overview-lineage";
import type {
  StatusOverviewModel,
  StatusOverviewUnit,
} from "../../model/status-overview-next-step/status-overview";
import type { ItemHandlers } from "../status-overview-inline-item-editor/status-overview-item-handlers";
import { LineageRowList } from "../status-overview-item-metadata/status-overview-lineage-row/status-overview-lineage-row";
import { TimelineEntryLane } from "../status-overview-status-input/status-overview-timeline-footer";
import { SavedRecords } from "../week-page/week-records-toggle";

function previousUnavailableNoticeText(
  column: StatusOverviewUnit["columns"]["priorCommitments"],
  t: AppTranslator<"leadOverview">,
): string | null {
  if (column.items.length > 0) return null;
  return column.availability === "unavailable" ? t("ln.pu") : t("ln.np");
}

function previousColumnNotice(
  unit: StatusOverviewUnit,
  hidePreviousColumn: boolean | undefined,
  t: AppTranslator<"leadOverview">,
): string | null {
  if (hidePreviousColumn) return null;
  return previousUnavailableNoticeText(unit.columns.lastWeek, t);
}

interface UnitEntryLaneProps {
  readonly unit: StatusOverviewUnit;
  readonly source: "current" | "next";
  readonly ineligible: boolean;
  readonly editorSlot: ItemHandlers["editorSlot"];
  readonly handlers: Omit<ItemHandlers, "editorSlot" | "recordSlot">;
}

function UnitEntryLane(props: UnitEntryLaneProps): JSX.Element {
  return (
    <TimelineEntryLane
      unit={props.unit}
      source={props.source}
      ineligible={props.ineligible}
      editorSlot={props.editorSlot}
      pasteStatus={props.handlers.pasteStatusByKey?.[`${props.unit.key}:${props.source}`]}
      onAddItem={props.handlers.onAddItem ?? (() => undefined)}
      onPasteLines={props.handlers.onPasteLines}
    />
  );
}

interface UnitEntryFooterInput {
  readonly unit: StatusOverviewUnit;
  readonly ineligible: boolean;
  readonly editorSlot: ItemHandlers["editorSlot"];
  readonly handlers: Omit<ItemHandlers, "editorSlot" | "recordSlot">;
}

function entryFooter(props: UnitEntryFooterInput): (source: "current" | "next") => JSX.Element {
  return (source) => (
    <UnitEntryLane
      unit={props.unit}
      source={source}
      ineligible={props.ineligible}
      editorSlot={props.editorSlot}
      handlers={props.handlers}
    />
  );
}

interface UnitRecordSlotProps {
  readonly unit: StatusOverviewUnit;
  readonly recordSlot: ItemHandlers["recordSlot"];
}

function UnitRecordSlot(props: UnitRecordSlotProps): JSX.Element | null {
  if (props.recordSlot?.unitKey !== props.unit.key) return null;
  return (
    <div className="min-w-0 border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)]/35 px-4 py-3">
      {props.recordSlot.content}
    </div>
  );
}

interface UnitWeekSectionsProps {
  readonly unit: StatusOverviewUnit;
  readonly rows: readonly StatusOverviewLineageRow[];
  readonly periods?: StatusOverviewModel["periods"] | undefined;
  readonly editable?: boolean | undefined;
  readonly hidePreviousColumn?: boolean | undefined;
  readonly editorSlot: ItemHandlers["editorSlot"];
  readonly recordSlot: ItemHandlers["recordSlot"];
  readonly handlers: Omit<ItemHandlers, "editorSlot" | "recordSlot">;
  /** Set on the week page, where saved records open on demand. */
  readonly recordsPanel: { readonly id: string; readonly open: boolean } | undefined;
}

export function UnitWeekSections(props: UnitWeekSectionsProps): JSX.Element {
  const { unit, rows, periods, editable, hidePreviousColumn } = props;
  const { editorSlot, recordSlot, handlers, recordsPanel } = props;
  const t = useTranslations("leadOverview");
  const ineligible = unit.kind === "product" && handlers.ownedStageStarts?.length === 0;
  const canRenderEntry =
    !unit.historical &&
    ((Boolean(handlers.onAddItem) && !ineligible) || editorSlot?.unitKey === unit.key);
  const footer = canRenderEntry
    ? entryFooter({ unit, ineligible, editorSlot, handlers })
    : undefined;
  return (
    <>
      <UnitRecordSlot unit={unit} recordSlot={recordSlot} />
      {!recordsPanel && <SavedRecords unit={unit} editable={editable} panel={undefined} />}
      <LineageRowList
        readOnly={!editable}
        rows={rows}
        periods={periods}
        editorSlot={editorSlot}
        hidePreviousColumn={hidePreviousColumn}
        previousNotice={previousColumnNotice(unit, hidePreviousColumn, t)}
        renderEntryFooter={footer}
        handlers={handlers}
      />
      {recordsPanel && <SavedRecords unit={unit} editable={editable} panel={recordsPanel} />}
    </>
  );
}
