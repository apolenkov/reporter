import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { usePhone } from "../../../../shared/hooks/viewport/use-phone";
import type { buildStatusOverviewLineage } from "../../model/stage-ownership/status-overview-lineage";
import type {
  StatusOverviewUnit,
  StatusOverviewUnitKind,
} from "../../model/status-overview-next-step/status-overview";
import type { OpenHealthDetail } from "../overview-week-grid/report-health-pulse";
import { PhoneQuestionSheet } from "../phone/phone-question-sheet";
import { StatusOverviewActivityEditor } from "../status-overview-activity-draft/status-overview-activity-editor";
import {
  type ActivityFieldsDisclosure,
  ActivityFieldsEditButton,
  useActivityFieldsDisclosure,
} from "../status-overview-activity-draft/status-overview-activity-fields";
import {
  isEmptyOnPaper,
  type StatusOverviewProps,
} from "../status-overview-outcome-audit/status-overview-props";
import { StatusOverviewUnitRow } from "../status-overview-outcome-audit/status-overview-row";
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
    (unit.kind === "activity" || unit.unstaged === true) &&
    overview.activityFieldsEditable === true &&
    !unit.historical &&
    overview.onActivityFieldsChange !== undefined &&
    unit.activityFields !== undefined
  );
}

interface FieldsFormProps {
  readonly overview: StatusOverviewProps;
  readonly unit: StatusOverviewUnit;
  readonly disclosure: ActivityFieldsDisclosure;
}

function ActivityFieldsForm({ overview, unit, disclosure }: FieldsFormProps) {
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
      onClose={() => {
        disclosure.setOpen(unit.id, false);
      }}
    />
  );
}

/** The week page shows the weekly fields inside the card, a phone over the page. */
function WeeklyFields(props: FieldsFormProps) {
  const { overview, unit, disclosure } = props;
  const phone = usePhone();
  const form = <ActivityFieldsForm {...props} />;
  if (!phone) return form;
  if (!canEditActivityFields(overview, unit) || !disclosure.isOpen(unit.id)) return null;
  return <PhoneQuestionSheet title={unit.name}>{form}</PhoneQuestionSheet>;
}

interface UnitGroupHeaderProps {
  readonly groupId: string;
  readonly label: string;
  readonly count: number;
  /** The week page shows a title only where it tells two groups apart. */
  readonly titled: boolean;
}

function ClassicGroupHeader({ groupId, label, count }: Omit<UnitGroupHeaderProps, "titled">) {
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

function UnitGroupHeader({ groupId, label, count, titled }: UnitGroupHeaderProps) {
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
  return <ClassicGroupHeader groupId={groupId} label={label} count={count} />;
}

function overviewHandlers(overview: StatusOverviewProps) {
  return {
    onEditItem: overview.onEditItem,
    onEditItemText: overview.onEditItemText,
    onAddItem: overview.onAddItem,
    onPasteLines: overview.onPasteLines,
    onAddRecord: overview.onAddRecord,
    onPlanItem: overview.onPlanItem,
    onMoveItem: overview.onMoveItem,
    onConfirmItem: overview.onConfirmItem,
    onSetStatus: overview.onSetStatus,
    onResolvePlan: overview.onResolvePlan,
    onRestorePlan: overview.onRestorePlan,
    onVerdict: overview.onVerdict,
  };
}

interface UnitEntryProps extends Omit<UnitGroupProps, "group"> {
  readonly unit: StatusOverviewUnit;
  readonly panelId: string;
  readonly disclosure: ActivityFieldsDisclosure;
}

function fieldsAction({ overview, unit, disclosure }: UnitEntryProps) {
  if (!canEditActivityFields(overview, unit)) return undefined;
  return <ActivityFieldsEditButton activityId={unit.id} name={unit.name} disclosure={disclosure} />;
}

function fieldsOpener({ overview, unit, disclosure }: UnitEntryProps) {
  if (!canEditActivityFields(overview, unit)) return undefined;
  return (opener: HTMLButtonElement | null) => {
    disclosure.buttonRef(unit.id)(opener);
    disclosure.setOpen(unit.id, true);
  };
}

function UnitEntry(props: UnitEntryProps) {
  const { unit, overview, lineage, onInspect, onCloseHealth, panelId } = props;
  const weekly = useOverviewLayout() === "week-page";
  return (
    <div className="min-w-0">
      <StatusOverviewUnitRow
        unit={unit}
        editable={overview.editable}
        periods={overview.model.periods}
        health={overview.health?.units.find((entry) => entry.key === unit.key)}
        healthPanelId={props.healthPanelId}
        healthExpanded={props.inspectionKey === unit.key}
        {...{ onInspect, onCloseHealth, panelId }}
        rows={lineage.get(unit.key) ?? []}
        pasteStatusByKey={overview.pasteStatusByKey}
        keptNextStableIds={overview.keptNextStableIds}
        hidePreviousColumn={overview.hidePreviousColumn}
        ownedStageStarts={ownedStageStarts(unit, overview)}
        {...overviewHandlers(overview)}
        {...stageActions(unit, overview)}
        {...unitEditors(unit, overview)}
        headerAction={fieldsAction(props)}
        onEditFields={fieldsOpener(props)}
        weeklyFields={weekly && <WeeklyFields {...props} />}
      />
      {!weekly && <ActivityFieldsForm {...props} />}
    </div>
  );
}

// A plain function: it holds no state, and UnitGroup passes its own props through.
function unitEntries(
  props: Omit<UnitGroupProps, "group">,
  units: readonly StatusOverviewUnit[],
  disclosure: ActivityFieldsDisclosure,
) {
  const { idPrefix } = props;
  return units.map((unit, index) => (
    <UnitEntry
      key={unit.key}
      unit={unit}
      idPrefix={idPrefix}
      overview={props.overview}
      lineage={props.lineage}
      inspectionKey={props.inspectionKey}
      healthPanelId={props.healthPanelId}
      onInspect={props.onInspect}
      onCloseHealth={props.onCloseHealth}
      panelId={`${idPrefix}-${unit.kind}-${String(index)}`}
      disclosure={disclosure}
    />
  ));
}

export function WeekList(props: Omit<UnitGroupProps, "group">): JSX.Element {
  const disclosure = useActivityFieldsDisclosure();
  const ordered = UNIT_GROUPS.flatMap(({ kind }) =>
    props.overview.model.units.filter((unit) => unit.kind === kind),
  );
  return <>{unitEntries(props, ordered, disclosure)}</>;
}

export function UnitGroup(props: UnitGroupProps): JSX.Element | null {
  const { group, idPrefix, overview, lineage } = props;
  const t = useTranslations("leadOverview");
  const { model } = overview;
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
      {unitEntries(props, units, disclosure)}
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
