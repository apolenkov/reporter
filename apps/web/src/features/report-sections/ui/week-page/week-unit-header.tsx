import { Info } from "lucide-react";
import type { JSX, MouseEvent, ReactNode } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { ReportHealthUnit } from "../../model/lead-submit-readiness/report-health-pulse";
import type { StatusOverviewUnit } from "../../model/status-overview-next-step/status-overview";
import type { OpenHealthDetail } from "../overview-week-grid/report-health-pulse";
import { UnitFacts, UnitName } from "../status-overview-status-input/status-overview-summary";
import { useOverviewLayout } from "./overview-layout-context";
import { WeekStatusMark } from "./week-status-mark";

/** Shown on hover, focus and touch; the control stays in the tab order either way. */
const REVEAL_ON_DEMAND =
  "opacity-0 group-hover/unit:opacity-100 focus-within:opacity-100 pointer-coarse:opacity-100 [@media(hover:none)]:opacity-100";

interface WeekUnitHeaderProps {
  readonly unit: StatusOverviewUnit;
  readonly health?: ReportHealthUnit | undefined;
  readonly healthExpanded: boolean;
  readonly healthPanelId: string;
  readonly onInspect: OpenHealthDetail;
  readonly headerAction?: ReactNode;
  /** Without the record starts the controls fit beside the name on a phone. */
  readonly readOnly?: boolean | undefined;
  /** The records count, the record starts and the collapse control. */
  readonly information?: ReactNode;
  readonly controls: ReactNode;
}

function UnitTitle(props: WeekUnitHeaderProps) {
  const { unit, health, healthExpanded, healthPanelId, onInspect, headerAction, readOnly } = props;
  const quiet = useOverviewLayout() === "week-page";
  return (
    <div
      className={`flex min-h-[var(--touch-target-min)] min-w-0 items-center gap-2 ${
        readOnly ? "max-md:flex-1 max-md:basis-2/3" : ""
      }`}
    >
      <UnitName
        quiet
        unit={unit}
        health={health}
        healthExpanded={healthExpanded}
        healthPanelId={healthPanelId}
        onInspect={onInspect}
      />
      {/* On the week page the edit rests visible and quiet: a control found
          only by hovering is not found. Elsewhere it waits for hover as before. */}
      {headerAction ? (
        <span className={quiet ? "shrink-0 text-muted-foreground" : REVEAL_ON_DEMAND}>
          {headerAction}
        </span>
      ) : null}
    </div>
  );
}

function UnitDetails({ unit, health, healthExpanded }: WeekUnitHeaderProps) {
  const description = unit.activityFields?.description;
  return (
    <>
      {/* What the lead wrote stays in sight; the other facts open behind the name. */}
      {description && health && !healthExpanded ? (
        <p className="order-1 basis-full pb-1 text-sm break-words whitespace-pre-wrap text-foreground">
          {description}
        </p>
      ) : null}
      {!health || healthExpanded ? (
        <div className="order-1 flex min-w-0 basis-full flex-wrap items-center gap-x-3 gap-y-2 pb-1">
          <UnitFacts unit={unit} health={health} />
        </div>
      ) : null}
    </>
  );
}

function ReaderHeader(props: WeekUnitHeaderProps): JSX.Element {
  const { unit, health, readOnly = false, controls } = props;
  const t = useTranslations("leadOverview");
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 px-4 md:pt-2">
      <UnitTitle {...props} />
      <div className={readOnly ? "max-md:order-1" : "contents"}>
        <WeekStatusMark status={health?.status ?? unit.status} unbackedMark={unit.unbackedMark} />
      </div>
      {unit.historical ? (
        <span className="text-xs font-semibold text-muted-foreground">{t("sh.hi")}</span>
      ) : null}
      <div
        className={`ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2 ${
          readOnly ? "max-md:contents" : ""
        }`}
      >
        {props.information}
        {controls}
      </div>
      <UnitDetails {...props} />
    </div>
  );
}

function foldHeader(event: MouseEvent<HTMLDivElement>): void {
  const header = event.currentTarget;
  if (
    !(event.target instanceof Element) ||
    event.target.closest("button,a,input,textarea,select,[role=button]")
  )
    return;
  const selection = window.getSelection();
  if (
    selection &&
    !selection.isCollapsed &&
    selection.anchorNode &&
    header.contains(selection.anchorNode)
  )
    return;
  header.querySelector<HTMLButtonElement>("[data-unit-collapse]")?.click();
}

function Inspection(props: WeekUnitHeaderProps) {
  const t = useTranslations("leadOverview");
  if (!props.health) return null;
  return (
    <button
      type="button"
      className="inline-flex size-11 shrink-0 items-center justify-center text-muted-foreground"
      aria-expanded={props.healthExpanded}
      aria-controls={props.healthExpanded ? props.healthPanelId : undefined}
      aria-label={t("hl.df", { name: props.unit.name })}
      onClick={(event) => {
        props.onInspect(props.unit.key, event.currentTarget);
      }}
    >
      <Info aria-hidden="true" className="size-4" />
    </button>
  );
}

export function WeekUnitHeader(props: WeekUnitHeaderProps): JSX.Element {
  const { unit, health } = props;
  const t = useTranslations("leadOverview");
  if (props.readOnly) return <ReaderHeader {...props} />;
  return (
    <div
      data-testid="week-header"
      className="week-header grid min-w-0 cursor-pointer items-start gap-x-3 rounded-t-lg px-4 pt-2 hover:bg-[var(--color-surface-hover)] md:grid-cols-[minmax(0,1fr)_auto]"
      onClickCapture={foldHeader}
    >
      <div className="flex min-h-11 min-w-0 flex-wrap items-center gap-x-3">
        <h4 className="min-w-0 py-1 font-semibold leading-5 max-md:basis-full">{unit.name}</h4>
        <WeekStatusMark status={health?.status ?? unit.status} unbackedMark={unit.unbackedMark} />
        {unit.historical ? (
          <span className="text-xs font-semibold text-muted-foreground">{t("sh.hi")}</span>
        ) : null}
        {props.information}
        <Inspection {...props} />
        {props.headerAction}
      </div>
      <div className="week-actions flex min-w-0 items-start justify-end gap-2 max-md:row-start-1">
        {props.controls}
      </div>
      {!health ? <UnitDetails {...props} /> : null}
    </div>
  );
}
