import { Compass, Package } from "lucide-react";
import { type JSX, type MouseEvent, type ReactNode, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { ReportHealthUnit } from "../../model/lead-submit-readiness/report-health-pulse";
import type { StatusOverviewUnit } from "../../model/status-overview-next-step/status-overview";
import type { OpenHealthDetail } from "../overview-week-grid/report-health-pulse";
import { UnitFacts, UnitName } from "../status-overview-status-input/status-overview-summary";
import { WeekStatusMark } from "./week-status-mark";

interface WeekUnitHeaderProps {
  readonly unit: StatusOverviewUnit;
  readonly health?: ReportHealthUnit | undefined;
  readonly healthExpanded: boolean;
  readonly healthPanelId: string;
  readonly onInspect: OpenHealthDetail;
  readonly headerAction?: ReactNode;
  /** A reader opens the health of the unit from its name. */
  readonly readOnly?: boolean | undefined;
  /** The records count, the record starts and the collapse control. */
  readonly information?: ReactNode;
  readonly controls: ReactNode;
}

export type WeekIssueKey = "noItems" | "needsStatus" | "unfinished";

export function WeekCardIssues({
  keys,
}: {
  readonly keys: readonly WeekIssueKey[];
}): JSX.Element | null {
  const t = useTranslations("leadOverview");
  // Keep the first entry at the same height when its warning wrapped on a phone.
  const [startedEmpty] = useState(keys.includes("noItems"));
  if (keys.length === 0) {
    if (!startedEmpty) return null;
    return (
      <span
        aria-hidden="true"
        data-reserve={t("wp.noItems")}
        className="invisible text-compact font-bold before:content-[attr(data-reserve)] print:hidden"
      />
    );
  }
  return (
    <span className="text-compact font-bold text-destructive">
      {[...new Set(keys)].map((key) => t(`wp.${key}`)).join(" · ")}
    </span>
  );
}

export function UnitKind({ kind }: { readonly kind: StatusOverviewUnit["kind"] }): JSX.Element {
  const t = useTranslations("leadOverview");
  const product = kind === "product";
  const Icon = product ? Package : Compass;
  const label = product ? t("sh.p") : t("sh.a");
  return (
    <span role="img" aria-label={label} title={label} className="shrink-0 text-muted-foreground">
      <Icon aria-hidden="true" className="size-4" />
    </span>
  );
}

function UnitTitle(props: WeekUnitHeaderProps): JSX.Element {
  const { unit, readOnly = false } = props;
  if (!readOnly) return <h4 className="min-w-0 py-1 font-semibold leading-5">{unit.name}</h4>;
  return (
    <UnitName
      quiet
      unit={unit}
      health={props.health}
      healthExpanded={props.healthExpanded}
      healthPanelId={props.healthPanelId}
      onInspect={props.onInspect}
    />
  );
}

// Below both columns of the header: what the lead wrote stays in sight for a
// reader; the other facts open behind the name.
function UnitDetails(props: WeekUnitHeaderProps): JSX.Element | null {
  const { unit, health, healthExpanded, readOnly = false } = props;
  const description = unit.activityFields?.description;
  if (!health || (readOnly && healthExpanded))
    return (
      <div className="flex min-w-0 flex-wrap items-center gap-2 md:col-span-2">
        <UnitFacts unit={unit} health={health} />
      </div>
    );
  if (!readOnly || !description) return null;
  return (
    <p className="pb-1 text-sm break-words whitespace-pre-wrap text-foreground md:col-span-2">
      {description}
    </p>
  );
}

function HistoricalMark({ unit }: { readonly unit: StatusOverviewUnit }): JSX.Element | null {
  const t = useTranslations("leadOverview");
  if (!unit.historical) return null;
  return <span className="text-xs font-semibold text-muted-foreground">{t("sh.hi")}</span>;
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

/** The one header of a unit card, for the lead who fills it in and for a reader. */
export function WeekUnitHeader(props: WeekUnitHeaderProps): JSX.Element {
  const { unit, health } = props;
  return (
    <div
      data-testid="week-header"
      className="week-header relative grid min-w-0 cursor-pointer items-start gap-x-2 rounded-lg bg-background px-4 pt-4 pb-2 hover:bg-muted md:py-2 has-[[data-unit-collapse][aria-expanded=true]]:rounded-b-none print:bg-transparent md:grid-cols-[minmax(0,1fr)_auto]"
      onClickCapture={foldHeader}
    >
      <div className="min-w-0 md:flex md:flex-wrap md:items-center md:gap-x-4">
        <div className="week-unit-title flex min-h-[var(--touch-target-min)] min-w-0 items-center gap-2">
          <UnitKind kind={unit.kind} />
          <UnitTitle {...props} />
          {props.headerAction}
        </div>
        <div className="flex min-h-[var(--touch-target-min)] min-w-0 flex-wrap items-center gap-2">
          <WeekStatusMark status={health?.status ?? unit.status} />
          <HistoricalMark unit={unit} />
          {props.information}
        </div>
      </div>
      <div className="week-actions flex min-w-0 items-start gap-2 md:justify-end">
        {props.controls}
      </div>
      <UnitDetails {...props} />
    </div>
  );
}
