import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, type ReactNode, useState } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { stageDisplayName } from "../../../../shared/lib/format/stage/stage-label";
import {
  statusLabel,
  statusToneClassName,
} from "../../../../shared/lib/status/status-presentation";
import { StatusGlyph, UnbackedMarkNote } from "../../../../shared/ui/feedback/slide-status-badge";
import type { ReportHealthUnit } from "../../model/lead-submit-readiness/report-health-pulse";
import type { StatusOverviewUnit } from "../../model/status-overview-next-step/status-overview";
import { healthLocations, type OpenHealthDetail } from "../overview-week-grid/report-health-pulse";

function StatusBadge({ unit }: { readonly unit: StatusOverviewUnit }) {
  const locale = useAppLocale();
  if (unit.status !== "blocked" && unit.status !== "at-risk") return null;
  return (
    <Badge tone="plain" className={`gap-1 border px-2 ${statusToneClassName(unit.status)}`}>
      <StatusGlyph status={unit.status} className="size-3" />
      {statusLabel(unit.status, "screen", locale)}
    </Badge>
  );
}

const STAGE_PREVIEW_COUNT = 3;

function StageList({
  name,
  stages,
}: {
  readonly name: string;
  readonly stages: StatusOverviewUnit["stages"];
}) {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  if (stages.length === 0) return null;
  return (
    <ul aria-label={t("sh.sf", { name })} className="space-y-1">
      {stages.map((stage) => (
        <li
          key={stage.name}
          className="flex items-center gap-1.5 break-words text-xs text-[var(--color-muted-foreground)]"
        >
          <StatusGlyph status={stage.status} className="size-3" />
          <span>
            {stageDisplayName(stage.name, locale)} · {statusLabel(stage.status, "screen", locale)}
          </span>
        </li>
      ))}
    </ul>
  );
}

function StageSummary({ unit }: { readonly unit: StatusOverviewUnit }) {
  const t = useTranslations("leadOverview");
  const [expanded, setExpanded] = useState(false);
  const visibleStages = expanded ? unit.stages : unit.stages.slice(0, STAGE_PREVIEW_COUNT);
  return (
    <>
      <StageList name={unit.name} stages={visibleStages} />
      {unit.stages.length > STAGE_PREVIEW_COUNT ? (
        <Button
          variant="bare"
          type="button"
          aria-expanded={expanded}
          onClick={() => {
            setExpanded(!expanded);
          }}
          className="min-h-[var(--touch-target-min)] rounded-[var(--radius-sm)] px-1 text-compact font-semibold text-[var(--color-primary)] hover:bg-[var(--color-surface-hover)]"
        >
          {expanded ? t("sh.shf") : t("sh.sha", { count: unit.stages.length })}
        </Button>
      ) : null}
    </>
  );
}

// One line under the name: a word stands only beside a stage that is off its schedule.
function StageLine({ unit }: { readonly unit: StatusOverviewUnit }) {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  if (unit.stages.length === 0) return null;
  return (
    <ul
      aria-label={t("sh.sf", { name: unit.name })}
      className="flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground"
    >
      {unit.stages.map((stage) => (
        <li key={stage.name} className="flex min-w-0 items-center gap-1 break-words">
          <StatusGlyph status={stage.status} className="size-3" />
          <span>
            {stageDisplayName(stage.name, locale)}
            <span className={stage.status === "on-track" ? "sr-only" : undefined}>
              {" · "}
              {statusLabel(stage.status, "screen", locale)}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

function HealthOrStages({
  health,
  unit,
  quiet,
}: {
  readonly health: ReportHealthUnit | undefined;
  readonly unit: StatusOverviewUnit;
  readonly quiet: boolean;
}): JSX.Element | null {
  const locale = useAppLocale();
  if (health) {
    const locations = healthLocations(health, locale);
    if (!locations) return null;
    return <p className="break-words text-xs text-[var(--color-muted-foreground)]">{locations}</p>;
  }
  return quiet ? <StageLine unit={unit} /> : <StageSummary unit={unit} />;
}

interface UnitNameProps {
  readonly unit: StatusOverviewUnit;
  readonly health?: ReportHealthUnit | undefined;
  readonly healthExpanded: boolean;
  readonly healthPanelId: string;
  readonly onInspect: OpenHealthDetail;
  /** The week page names the unit in the text colour: green marks actions only. */
  readonly quiet?: boolean;
}

function InspectableName(props: UnitNameProps) {
  const { unit, healthExpanded, healthPanelId, onInspect, quiet = false } = props;
  const nameTone = quiet
    ? "py-1 text-[var(--color-foreground)] decoration-transparent"
    : "text-[var(--color-primary)] decoration-[var(--color-border-strong)]";
  return (
    <h4 className="min-w-0">
      <Button
        variant="bare"
        type="button"
        data-print-content="true"
        aria-expanded={healthExpanded}
        aria-controls={healthExpanded ? healthPanelId : undefined}
        onClick={(event) => {
          onInspect(unit.key, event.currentTarget);
        }}
        className={`min-h-[var(--touch-target-min)] min-w-0 max-w-full rounded-[var(--radius-sm)] text-left font-semibold leading-5 break-words underline underline-offset-4 hover:decoration-current ${nameTone}`}
      >
        {unit.name}
      </Button>
    </h4>
  );
}

export function UnitName(props: UnitNameProps): JSX.Element {
  if (!props.health) {
    return (
      <h4 className="min-w-0 py-1 break-words font-semibold leading-5 text-[var(--color-foreground)]">
        {props.unit.name}
      </h4>
    );
  }
  return (
    <InspectableName
      unit={props.unit}
      healthExpanded={props.healthExpanded}
      healthPanelId={props.healthPanelId}
      onInspect={props.onInspect}
      quiet={props.quiet ?? false}
    />
  );
}

interface UnitSummaryProps extends Omit<UnitNameProps, "quiet"> {
  readonly headerAction?: ReactNode;
}

export function StatusOverviewUnitSummary(props: UnitSummaryProps): JSX.Element {
  const { unit, health } = props;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
      <div className="flex min-w-0 items-center gap-2">
        <UnitName
          unit={unit}
          health={health}
          healthExpanded={props.healthExpanded}
          healthPanelId={props.healthPanelId}
          onInspect={props.onInspect}
        />
        {props.headerAction}
      </div>
      <UnitFacts unit={unit} health={health} badges />
    </div>
  );
}

interface UnitFactsProps {
  readonly unit: StatusOverviewUnit;
  readonly health?: ReportHealthUnit | undefined;
  readonly badges?: boolean;
}

function StageCount({ count, shown }: { readonly count: number; readonly shown: boolean }) {
  const t = useTranslations("leadOverview");
  if (count === 0 || !shown) return null;
  return (
    <span className="text-xs text-[var(--color-muted-foreground)]">{t("sh.sc2", { count })}</span>
  );
}

function UnitBadges({ unit, health, badges }: UnitFactsProps) {
  const t = useTranslations("leadOverview");
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 empty:hidden">
      {badges ? (
        <>
          <StatusBadge unit={health ? { ...unit, status: health.status } : unit} />
          <UnbackedMarkNote mark={unit.unbackedMark} />
        </>
      ) : null}
      {badges && unit.historical ? (
        <span className="text-xs font-semibold text-[var(--color-muted-foreground)]">
          {t("sh.hi")}
        </span>
      ) : null}
      <StageCount count={unit.stages.length} shown={badges === true || health !== undefined} />
    </div>
  );
}

function LinkedProducts({ names }: { readonly names: StatusOverviewUnit["linkedProducts"] }) {
  const t = useTranslations("leadOverview");
  if (names.length === 0) return null;
  return (
    <p className="break-words text-xs text-[var(--color-muted-foreground)]">
      {t("sh.pl", { names: names.join(", ") })}
    </p>
  );
}

/** Description, stages and linked products; `badges` adds the classic status marks. */
export function UnitFacts({ unit, health, badges = false }: UnitFactsProps): JSX.Element {
  const description = unit.activityFields?.description;
  return (
    <>
      {description ? (
        <p className="whitespace-pre-wrap break-words text-sm text-[var(--color-foreground)]">
          {description}
        </p>
      ) : null}
      <UnitBadges unit={unit} health={health} badges={badges} />
      <HealthOrStages health={health} unit={unit} quiet={!badges} />
      <LinkedProducts names={unit.linkedProducts} />
    </>
  );
}
