import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { buildStatusOverviewLineage } from "../../model/stage-ownership/status-overview-lineage";
import type {
  StatusOverviewUnit,
  StatusOverviewUnitKind,
} from "../../model/status-overview-next-step/status-overview";
import type { OpenHealthDetail } from "../overview-week-grid/report-health-pulse";
import { StatusOverviewActivityEditor } from "../status-overview-activity-draft/status-overview-activity-editor";
import {
  type ActivityFieldsDisclosure,
  ActivityFieldsEditButton,
  useActivityFieldsDisclosure,
} from "../status-overview-activity-draft/status-overview-activity-fields";
import type { StatusOverviewProps } from "../status-overview-outcome-audit/status-overview-props";
import {
  isEmptyOnPaper,
  StatusOverviewUnitRow,
} from "../status-overview-outcome-audit/status-overview-row";
import { useOverviewLayout } from "../week-page/overview-layout-context";

export const UNIT_GROUPS: readonly {
  readonly kind: StatusOverviewUnitKind;
  readonly labelKey: "sh.ps" | "ov.ag";
}[] = [
  { kind: "product", labelKey: "sh.ps" },
  { kind: "activity", labelKey: "ov.ag" },
];

interface UnitGroupProps {
  readonly group: (typeof UNIT_GROUPS)[number];
  readonly idPrefix: string;
  readonly overview: StatusOverviewProps;
  readonly lineage: ReturnType<typeof buildStatusOverviewLineage>;
  readonly inspectionKey: string | undefined;
  readonly healthPanelId: string;
  readonly onInspect: OpenHealthDetail;
  readonly onCloseHealth: () => void;
}

function stageActions(unit: StatusOverviewUnit, overview: StatusOverviewProps) {
  return {
    onSetStages: unit.kind === "product" && !unit.historical ? overview.onSetStages : undefined,
    ownedStages:
      unit.kind === "product"
        ? (overview.ownedStageStartsForProduct?.(unit.id) ?? unit.stages.map((stage) => stage.name))
        : undefined,
  };
}

function canEditActivityFields(overview: StatusOverviewProps, unit: StatusOverviewUnit): boolean {
  return (
    unit.kind === "activity" &&
    overview.activityFieldsEditable === true &&
    !unit.historical &&
    overview.onActivityFieldsChange !== undefined &&
    unit.activityFields !== undefined
  );
}

function ActivityFieldsForm({
  overview,
  unit,
  disclosure,
}: {
  readonly overview: StatusOverviewProps;
  readonly unit: StatusOverviewUnit;
  readonly disclosure: ActivityFieldsDisclosure;
}) {
  if (
    !canEditActivityFields(overview, unit) ||
    !disclosure.isOpen(unit.id) ||
    overview.onActivityFieldsChange === undefined ||
    unit.activityFields === undefined
  ) {
    return null;
  }
  return (
    <StatusOverviewActivityEditor
      activityId={unit.id}
      values={unit.activityFields}
      onChange={overview.onActivityFieldsChange}
      onPendingChange={overview.onActivityFieldsPendingChange}
      onClose={() => disclosure.setOpen(unit.id, false)}
    />
  );
}

function UnitGroupHeader({
  groupId,
  label,
  count,
  titled,
}: {
  readonly groupId: string;
  readonly label: string;
  readonly count: number;
  /** The week page shows a title only where it tells two groups apart. */
  readonly titled: boolean;
}) {
  if (useOverviewLayout() === "week-page")
    return (
      <h3
        id={groupId}
        className={
          titled
            ? "py-2 text-sm font-semibold text-[var(--color-foreground)]"
            : "sr-only print:not-sr-only"
        }
      >
        {label}
      </h3>
    );
  return (
    <div className="flex items-center justify-between gap-3 bg-[var(--color-surface-muted)] px-4 py-2">
      <h3
        id={groupId}
        className="text-base font-semibold tracking-[-0.01em] text-[var(--color-primary)]"
      >
        {label}
      </h3>
      <span className="text-xs text-[var(--color-muted-foreground)]">{count}</span>
    </div>
  );
}

export function UnitGroup({
  group,
  idPrefix,
  overview,
  lineage,
  inspectionKey,
  healthPanelId,
  onInspect,
  onCloseHealth,
}: UnitGroupProps): JSX.Element | null {
  const t = useTranslations("leadOverview");
  const { model, health } = overview;
  const disclosure = useActivityFieldsDisclosure();
  const units = model.units.filter((unit) => unit.kind === group.kind);
  if (units.length === 0) return null;
  const groupId = `${idPrefix}-${group.kind}-heading`;
  const printEmpty = units.every((unit) =>
    isEmptyOnPaper(unit, lineage.get(unit.key) ?? [], overview.hidePreviousColumn),
  );
  return (
    <section
      aria-labelledby={groupId}
      data-print-empty={printEmpty ? "true" : undefined}
      className="border-t border-[var(--color-border-subtle)] first:border-t-0 [[data-overview-variant]_&]:border-t-0"
    >
      <UnitGroupHeader
        groupId={groupId}
        label={t(group.labelKey)}
        count={units.length}
        titled={group.kind === "activity" && units.length < model.units.length}
      />
      {units.map((unit, index) => (
        <div key={unit.key} className="min-w-0">
          <StatusOverviewUnitRow
            unit={unit}
            editable={overview.editable}
            periods={model.periods}
            health={health?.units.find((entry) => entry.key === unit.key)}
            healthPanelId={healthPanelId}
            healthExpanded={inspectionKey === unit.key}
            onInspect={onInspect}
            onCloseHealth={onCloseHealth}
            rows={lineage.get(unit.key) ?? []}
            panelId={`${idPrefix}-${group.kind}-${String(index)}`}
            onEditItem={overview.onEditItem}
            onEditItemText={overview.onEditItemText}
            onAddItem={overview.onAddItem}
            onPasteLines={overview.onPasteLines}
            pasteStatusByKey={overview.pasteStatusByKey}
            keptNextStableIds={overview.keptNextStableIds}
            hidePreviousColumn={overview.hidePreviousColumn}
            onAddRecord={overview.onAddRecord}
            ownedStageStarts={ownedStageStarts(unit, overview)}
            onPlanItem={overview.onPlanItem}
            onMoveItem={overview.onMoveItem}
            onConfirmItem={overview.onConfirmItem}
            onSetStatus={overview.onSetStatus}
            {...stageActions(unit, overview)}
            onResolvePlan={overview.onResolvePlan}
            onRestorePlan={overview.onRestorePlan}
            onVerdict={overview.onVerdict}
            {...unitEditors(unit, overview)}
            headerAction={
              canEditActivityFields(overview, unit) ? (
                <ActivityFieldsEditButton
                  activityId={unit.id}
                  name={unit.name}
                  disclosure={disclosure}
                />
              ) : undefined
            }
          />
          <ActivityFieldsForm overview={overview} unit={unit} disclosure={disclosure} />
        </div>
      ))}
    </section>
  );
}

function ownedStageStarts(unit: StatusOverviewUnit, overview: UnitGroupProps["overview"]) {
  return unit.kind === "product" && !unit.historical
    ? overview.ownedStageStartsForProduct?.(unit.id)
    : undefined;
}

function unitEditors(unit: StatusOverviewUnit, overview: StatusOverviewProps) {
  return {
    editorSlot: overview.editorSlot?.unitKey === unit.key ? overview.editorSlot : undefined,
    recordSlot: overview.recordSlot?.unitKey === unit.key ? overview.recordSlot : undefined,
  };
}
