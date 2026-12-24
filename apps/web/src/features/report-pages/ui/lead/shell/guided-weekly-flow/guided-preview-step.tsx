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
  WeekPageCards,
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
      id="overview-readiness"
      tabIndex={-1}
      className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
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

function PreviewHeading(): JSX.Element {
  const t = useTranslations("guided");
  return (
    <div className="mb-3 flex flex-wrap items-baseline gap-x-2 text-compact text-[var(--color-muted-foreground)]">
      <h2 className="font-semibold text-[var(--color-foreground)]">{t("preview.title")}</h2>
      <p>{t("preview.hint")}</p>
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

  return (
    <section
      aria-label={t("preview.sectionLabel")}
      data-testid="guided-preview-step"
      className="space-y-4"
    >
      <div>
        <PreviewHeading />
        <StatusOverviewColumnHeadings periods={model.periods} />
        {activeUnits.length === 0 ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">{t("preview.empty")}</p>
        ) : (
          <WeekPageCards>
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
          </WeekPageCards>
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
