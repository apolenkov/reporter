import type { JSX, ReactNode } from "react";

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
        <div className="order-1 flex min-w-0 basis-full flex-wrap items-center gap-x-3 gap-y-1 pb-1">
          <UnitFacts unit={unit} health={health} />
        </div>
      ) : null}
    </>
  );
}

export function WeekUnitHeader(props: WeekUnitHeaderProps): JSX.Element {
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
        className={`ml-auto flex min-w-0 flex-wrap items-center justify-end gap-x-1 ${
          readOnly ? "max-md:contents" : ""
        }`}
      >
        {controls}
      </div>
      <UnitDetails {...props} />
    </div>
  );
}
