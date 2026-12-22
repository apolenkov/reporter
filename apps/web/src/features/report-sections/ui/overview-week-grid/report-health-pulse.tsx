import { type JSX, type MouseEvent, useState } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { createTranslatorFor } from "../../../../i18n/translate";
import { stageDisplayList, stageDisplayName } from "../../../../shared/lib/format/stage-label";
import {
  SlideStatusBadge,
  UnbackedMarkNote,
} from "../../../../shared/ui/feedback/slide-status-badge";
import type {
  ReportHealthPulse,
  ReportHealthUnit,
} from "../../model/lead-submit-readiness/report-health-pulse";

export type OpenHealthDetail = (key: string, opener: HTMLButtonElement) => void;

export function healthLocations(unit: ReportHealthUnit, locale: AppLocale = "en"): string {
  const t = createTranslatorFor(locale, "leadOverview");
  const problems = unit.stages.filter(
    (stage) => stage.status === "blocked" || stage.status === "at-risk",
  );
  const labels = [
    stageDisplayList(
      problems.map((stage) => stage.name),
      locale,
    ),
    unit.missingStages.length > 0
      ? t("hl.nr", { stages: stageDisplayList(unit.missingStages, locale) })
      : "",
  ].filter(Boolean);
  if (labels.length > 0) return labels.join(" · ");
  if (unit.status === "empty") return t("hl.sn");
  return "";
}

function healthyLabel(total: number, locale: AppLocale): string {
  return createTranslatorFor(locale, "leadOverview")("hl.h", { count: total });
}

function MarkedCount({ count }: { readonly count: number }) {
  const t = useTranslations("common");
  if (count === 0) return null;
  return (
    <span className="text-[var(--color-muted-foreground)]">
      {" · "}
      {t("statuses.markedCount", { count })}
    </span>
  );
}

function HealthyLine({ total, marked }: { readonly total: number; readonly marked: number }) {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  return (
    <p className="min-h-[var(--touch-target-min)] py-3 text-sm text-[var(--color-muted-foreground)]">
      <span className="font-semibold text-[var(--color-foreground)]">{t("hl.rh")}</span>
      {" · "}
      {healthyLabel(total, locale)}
      <MarkedCount count={marked} />
    </p>
  );
}

function HealthAttentionList({
  units,
  onInspect,
}: {
  readonly units: readonly ReportHealthUnit[];
  readonly onInspect: OpenHealthDetail;
}) {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  return (
    <ul className="mt-3 grid min-w-0 gap-2 lg:grid-cols-2">
      {units.map((unit) => (
        <li key={unit.key} className="min-w-0">
          <button
            type="button"
            onClick={(event: MouseEvent<HTMLButtonElement>) =>
              onInspect(unit.key, event.currentTarget)
            }
            className="flex min-h-[var(--touch-target-min)] w-full min-w-0 flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] px-3 py-2 text-left hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
            aria-label={t("hl.i", { name: unit.name })}
          >
            <span className="min-w-0 flex-1 break-words">
              <span className="block text-sm font-semibold text-[var(--color-primary)]">
                {unit.name}
              </span>
              {healthLocations(unit, locale) ? (
                <span className="block text-xs text-[var(--color-muted-foreground)]">
                  {healthLocations(unit, locale)}
                </span>
              ) : null}
            </span>
            <SlideStatusBadge status={unit.status} labelVariant="screen" />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function ReportHealthPulseView({
  health,
  onInspect,
}: {
  readonly health: ReportHealthPulse;
  readonly onInspect: OpenHealthDetail;
}): JSX.Element {
  const t = useTranslations("leadOverview");
  const [open, setOpen] = useState(false);
  const attention = health.units.filter(
    (unit) =>
      !unit.historical &&
      (unit.status === "blocked" ||
        unit.status === "at-risk" ||
        unit.status === "empty" ||
        unit.missingStages.length > 0),
  );
  return (
    <section
      aria-label={t("hl.rh")}
      className="mb-5 min-w-0 rounded-[var(--radius)] border border-[var(--color-border-subtle)] bg-[var(--color-card)] px-4 md:mb-7"
    >
      {attention.length === 0 ? (
        <HealthyLine total={health.total} marked={health.marked} />
      ) : (
        <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
          <summary
            onClick={(event) => {
              event.preventDefault();
              setOpen(!open);
            }}
            className="min-h-[var(--touch-target-min)] cursor-pointer rounded-[var(--radius-sm)] py-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] md:py-4"
          >
            <span className="font-semibold text-[var(--color-foreground)]">{t("hl.rh")}</span>
            {" · "}
            <span className="text-[var(--color-muted-foreground)]">
              {t("hl.s", {
                blocked: health.blocked,
                atRisk: health.atRisk,
                missing: health.missing,
                total: health.total,
              })}
            </span>
            <MarkedCount count={health.marked} />
          </summary>
          {open ? (
            <>
              <p className="text-compact text-[var(--color-muted-foreground)]">
                {t("hl.uc", { count: health.total })}
              </p>
              <HealthAttentionList units={attention} onInspect={onInspect} />
              <p className="my-3 text-compact text-[var(--color-muted-foreground)]">{t("hl.ih")}</p>
            </>
          ) : null}
        </details>
      )}
    </section>
  );
}

function HealthStageList({ unit }: { readonly unit: ReportHealthUnit }) {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  if (unit.stages.length === 0) return null;
  return (
    <ul
      aria-label={t("hl.as", { name: unit.name })}
      className="mt-4 grid min-w-0 gap-2 sm:grid-cols-2 lg:grid-cols-3"
    >
      {unit.stages.map((stage) => (
        <li
          key={stage.name}
          className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] p-2 text-sm"
        >
          <span className="min-w-0 break-words">{stageDisplayName(stage.name, locale)}</span>
          <SlideStatusBadge status={stage.status} labelVariant="screen" />
        </li>
      ))}
    </ul>
  );
}

function HealthRiskList({ risks }: { readonly risks: ReportHealthUnit["risks"] }) {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  return (
    <div className="mt-4 space-y-3">
      <h5 className="text-sm font-semibold">{t("sh.rb")}</h5>
      {risks.length === 0 ? (
        <p className="text-sm text-[var(--color-muted-foreground)]">{t("hl.rd")}</p>
      ) : (
        risks.map((risk) => (
          <div
            key={risk.id}
            className="min-w-0 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-card)] p-3"
          >
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <SlideStatusBadge status={risk.severity} labelVariant="screen" />
              <span className="break-words text-xs text-[var(--color-muted-foreground)]">
                {stageDisplayList(risk.locations, locale)}
              </span>
            </div>
            <dl className="space-y-2 break-words text-sm">
              <div>
                <dt className="font-semibold">{t("hl.c")}</dt>
                <dd className="whitespace-pre-wrap">{risk.description || t("hl.np")}</dd>
              </div>
              <div>
                <dt className="font-semibold">{t("sh.i")}</dt>
                <dd className="whitespace-pre-wrap">{risk.impact || t("hl.np")}</dd>
              </div>
              <div>
                <dt className="font-semibold">{t("sh.m")}</dt>
                <dd className="whitespace-pre-wrap">{risk.mitigation || t("hl.np")}</dd>
              </div>
            </dl>
          </div>
        ))
      )}
    </div>
  );
}

export function ReportHealthDetail({
  unit,
  panelId,
  onClose,
}: {
  readonly unit: ReportHealthUnit;
  readonly panelId: string;
  readonly onClose: () => void;
}): JSX.Element {
  const t = useTranslations("leadOverview");
  return (
    <section
      id={panelId}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose();
        }
      }}
      aria-label={t("hl.df", { name: unit.name })}
      className="m-3 min-w-0 scroll-mt-24 rounded-[var(--radius-sm)] border border-[var(--color-border-strong)] bg-[var(--color-surface-muted)] p-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h4 className="break-words font-semibold">{t("hl.dh", { name: unit.name })}</h4>
          <div className="mt-2">
            <SlideStatusBadge status={unit.status} labelVariant="screen" />
            <UnbackedMarkNote mark={unit.unbackedMark} />
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[var(--touch-target-min)] rounded-[var(--radius-sm)] px-3 text-sm font-semibold text-[var(--color-primary)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
        >
          {t("hl.cl")}
        </button>
      </div>
      {unit.historical ? (
        <p className="mt-3 text-sm text-[var(--color-muted-foreground)]">{t("hl.hi")}</p>
      ) : null}
      <HealthStageList unit={unit} />
      {unit.kind === "activity" ? (
        <p className="mt-3 text-compact text-[var(--color-muted-foreground)]">{t("hl.ai")}</p>
      ) : null}
      <HealthRiskList risks={unit.risks} />
      <p className="mt-4 text-compact text-[var(--color-muted-foreground)]">{t("hl.ro")}</p>
    </section>
  );
}
