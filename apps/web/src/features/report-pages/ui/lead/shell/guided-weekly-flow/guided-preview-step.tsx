"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, useId } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import {
  buildStatusOverviewLineage,
  type LeadSubmitReadiness,
  StatusOverviewColumnHeadings,
  type StatusOverviewItem,
  type StatusOverviewModel,
  StatusOverviewUnitRow,
} from "../../../../../report-sections";
import { LeadSubmitReadinessSummary } from "../../chrome/lead-form-toolbar-layout/lead-submit-readiness-summary";
import { focusCompletionIssue } from "../../chrome/overview-completion-focus/overview-completion-focus";

interface GuidedPreviewStepProps {
  readonly model: StatusOverviewModel;
  readonly readiness: LeadSubmitReadiness;
  readonly hasUnansweredPlans: boolean;
  readonly pendingInput: boolean;
  readonly submitDisabled: boolean;
  readonly onBackToEdit: () => void;
  readonly onClarifyRecord: (target: NonNullable<StatusOverviewItem["editTarget"]>) => void;
  readonly onRequestSubmit: () => void;
}

const noop = () => undefined;

function clarifyRecord(
  item: StatusOverviewItem,
  onBackToEdit: () => void,
  onClarifyRecord: (target: NonNullable<StatusOverviewItem["editTarget"]>) => void,
): void {
  onBackToEdit();
  if (item.editTarget) onClarifyRecord(item.editTarget);
}

function PreviewReadinessPanel({
  hasUnansweredPlans,
  pendingInput,
  readiness,
  onBackToEdit,
  onRequestSubmit,
}: {
  readonly hasUnansweredPlans: boolean;
  readonly pendingInput: boolean;
  readonly readiness: LeadSubmitReadiness;
  readonly onBackToEdit: () => void;
  readonly onRequestSubmit: () => void;
}) {
  return (
    <div
      onClickCapture={(event) => {
        if (!(event.target instanceof Element)) return;
        const link = event.target.closest<HTMLAnchorElement>('a[href^="#"]');
        const targetId = link?.getAttribute("href")?.slice(1);
        if (!targetId) return;
        event.preventDefault();
        onBackToEdit();
        requestAnimationFrame(() => focusCompletionIssue(targetId));
      }}
    >
      <LeadSubmitReadinessSummary
        hasUnansweredPlans={hasUnansweredPlans}
        pendingInput={pendingInput}
        readiness={readiness}
        onSubmit={onRequestSubmit}
        showSubmitAction={false}
        showAutosaveStatus={false}
      />
    </div>
  );
}

function PreviewCardHeader({
  periodHeading,
  onBackToEdit,
}: {
  readonly periodHeading: string;
  readonly onBackToEdit: () => void;
}) {
  const t = useTranslations("guided");
  return (
    <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-[var(--color-border-subtle)] pb-3">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-[var(--color-muted-foreground)]">
          {t("preview.eyebrow")}
        </p>
        <h2 className="mt-0.5 text-lg font-semibold text-[var(--color-primary)]">
          {periodHeading}
        </h2>
        <p className="mt-0.5 text-sm text-[var(--color-muted-foreground)]">{t("preview.hint")}</p>
      </div>
      <Button type="button" variant="outline" onClick={onBackToEdit}>
        {t("preview.backToEdit")}
      </Button>
    </div>
  );
}

export function GuidedPreviewStep({
  model,
  readiness,
  hasUnansweredPlans,
  pendingInput,
  submitDisabled,
  onBackToEdit,
  onClarifyRecord,
  onRequestSubmit,
}: GuidedPreviewStepProps): JSX.Element {
  const t = useTranslations("guided");
  const idPrefix = useId();
  const activeUnits = model.units.filter((unit) => !unit.historical);
  const lineage = buildStatusOverviewLineage(activeUnits);
  const blockers = readiness.blockingIssues.length;
  const periodHeading =
    model.periods.currentWeek.trim().length > 0
      ? model.periods.currentWeek
      : t("preview.periodFallback");

  return (
    <section
      aria-label={t("preview.sectionLabel")}
      data-testid="guided-preview-step"
      className="space-y-4"
    >
      <div className="card-surface rounded-[var(--radius)] border border-[var(--color-border-strong)] bg-[var(--color-card)] p-5">
        <PreviewCardHeader periodHeading={periodHeading} onBackToEdit={onBackToEdit} />
        <StatusOverviewColumnHeadings periods={model.periods} />

        {activeUnits.length === 0 ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">{t("preview.empty")}</p>
        ) : (
          <div className="space-y-4">
            {activeUnits.map((unit, index) => (
              <StatusOverviewUnitRow
                key={unit.key}
                unit={unit}
                editable={false}
                periods={model.periods}
                rows={lineage.get(unit.key) ?? []}
                panelId={`${idPrefix}-preview-${String(index)}`}
                healthPanelId={`${idPrefix}-preview-health-${String(index)}`}
                healthExpanded={false}
                onInspect={noop}
                onCloseHealth={noop}
                onClarify={(item) => clarifyRecord(item, onBackToEdit, onClarifyRecord)}
              />
            ))}
          </div>
        )}
      </div>

      <PreviewReadinessPanel
        hasUnansweredPlans={hasUnansweredPlans}
        pendingInput={pendingInput}
        readiness={readiness}
        onBackToEdit={onBackToEdit}
        onRequestSubmit={onRequestSubmit}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button type="button" variant="outline" onClick={onBackToEdit}>
          {t("preview.backToEdit")}
        </Button>
        <Button type="button" disabled={blockers > 0 || submitDisabled} onClick={onRequestSubmit}>
          {blockers > 0
            ? t("preview.finishIssues", { count: blockers })
            : t("preview.confirmAndSubmit")}
        </Button>
      </div>
    </section>
  );
}
