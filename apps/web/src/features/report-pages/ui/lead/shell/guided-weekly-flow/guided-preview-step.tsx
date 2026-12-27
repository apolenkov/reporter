"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import { type JSX, type MouseEvent, useId } from "react";
import { flushSync } from "react-dom";

import { useTranslations } from "../../../../../../i18n/provider";
import {
  buildStatusOverviewLineage,
  duplicateLineIndexes,
  type LeadSubmitReadiness,
  previewHealth,
  type ReportHealthPulse,
  StatusOverviewColumnHeadings,
  type StatusOverviewItem,
  type StatusOverviewModel,
  StatusOverviewUnitRow,
  useHealthInspection,
  WeekPageCards,
} from "../../../../../report-sections";
import { LeadSubmitReadinessSummary } from "../../chrome/lead-form-toolbar-layout/lead-submit-readiness-summary";
import { focusCompletionIssue } from "../../chrome/overview-completion-focus/overview-completion-focus";

interface GuidedPreviewStepProps {
  readonly model: StatusOverviewModel;
  readonly health: ReportHealthPulse;
  readonly readiness: LeadSubmitReadiness;
  readonly hasUnansweredPlans: boolean;
  readonly pendingInput: boolean;
  readonly submitDisabled: boolean;
  readonly onBackToEdit: () => void;
  readonly onReturn?: () => void;
  readonly onClarifyRecord: (target: NonNullable<StatusOverviewItem["editTarget"]>) => void;
  readonly onRequestSubmit: () => void;
}

function clarifyRecord(
  unitKey: string,
  item: StatusOverviewItem,
  {
    onBackToEdit,
    onClarifyRecord,
  }: Pick<GuidedPreviewStepProps, "onBackToEdit" | "onClarifyRecord">,
): void {
  flushSync(onBackToEdit);
  const card = document.getElementById(unitKey);
  const fold = card?.querySelector<HTMLButtonElement>(
    'button[data-unit-collapse][aria-expanded="false"]',
  );
  if (fold)
    flushSync(() => {
      fold.click();
    });
  if (item.editTarget) onClarifyRecord(item.editTarget);
}

// A completion link leaves the preview first: its target lives on the writing step.
function followCompletionLink(event: MouseEvent<HTMLDivElement>, onBackToEdit: () => void): void {
  if (!(event.target instanceof Element)) return;
  const link = event.target.closest<HTMLAnchorElement>('a[href^="#"]');
  const targetId = link?.getAttribute("href")?.slice(1);
  if (!targetId) return;
  event.preventDefault();
  event.stopPropagation();
  flushSync(onBackToEdit);
  focusCompletionIssue(targetId);
}

function RepeatedEntries({ model }: Pick<GuidedPreviewStepProps, "model">) {
  const t = useTranslations("leadHeader");
  return model.units.flatMap((unit) =>
    (["currentWeek", "nextWeek"] as const).map((week) => {
      const { items } = unit.columns[week];
      const indexes = duplicateLineIndexes(
        items.map((item) => item.text),
        [],
      );
      const first = indexes.at(0);
      if (first === undefined) return null;
      const item = items[first];
      if (!item) return null;
      return (
        <a
          key={`${unit.key}:${week}`}
          href={`#title:${item.source}:${item.stableId ?? item.key}`}
          className="block min-h-11 content-center text-sm text-[var(--color-muted-foreground)] underline underline-offset-4"
        >
          {t("readiness.duplicates", { count: indexes.length })} · {unit.name} ·{" "}
          {model.periods[week]}
        </a>
      );
    }),
  );
}

function PreviewReadinessPanel(props: GuidedPreviewStepProps) {
  return (
    <div
      id="overview-readiness"
      tabIndex={-1}
      className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
      onClickCapture={(event) => {
        followCompletionLink(event, props.onBackToEdit);
      }}
    >
      <LeadSubmitReadinessSummary
        reminder={<RepeatedEntries model={props.model} />}
        hasUnansweredPlans={props.hasUnansweredPlans}
        pendingInput={props.pendingInput}
        readiness={props.readiness}
        onSubmit={props.onRequestSubmit}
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

type PreviewUnitsProps = Pick<
  GuidedPreviewStepProps,
  "model" | "health" | "onBackToEdit" | "onClarifyRecord"
>;

function NoPreviewUnits({ unassigned }: { readonly unassigned: boolean }): JSX.Element {
  const t = useTranslations("guided");
  const tOverview = useTranslations("leadOverview");
  if (unassigned) {
    return (
      <EmptyState size="compact" title={tOverview("ov.na")} description={tOverview("ov.nh")} />
    );
  }
  return <p className="text-sm text-[var(--color-muted-foreground)]">{t("preview.empty")}</p>;
}

function PreviewUnits({ model, health, onBackToEdit, onClarifyRecord }: PreviewUnitsProps) {
  const idPrefix = useId();
  const details = useHealthInspection(idPrefix);
  const activeUnits = model.units.filter((unit) => !unit.historical);
  const lineage = buildStatusOverviewLineage(activeUnits);
  const byKey = new Map(health.units.map((unit) => [unit.key, previewHealth(unit)]));
  if (activeUnits.length === 0) return <NoPreviewUnits unassigned={model.units.length === 0} />;
  return (
    <WeekPageCards>
      {activeUnits.map((unit, index) => (
        <StatusOverviewUnitRow
          key={unit.key}
          unit={unit}
          health={byKey.get(unit.key)}
          editable={false}
          periods={model.periods}
          rows={lineage.get(unit.key) ?? []}
          panelId={`${idPrefix}-preview-${String(index)}`}
          healthPanelId={details.healthPanelId}
          healthExpanded={details.inspection?.key === unit.key}
          onInspect={details.openInspection}
          onCloseHealth={details.closeInspection}
          onClarify={(item) => {
            clarifyRecord(unit.key, item, { onBackToEdit, onClarifyRecord });
          }}
        />
      ))}
    </WeekPageCards>
  );
}

function PreviewActions({
  emptySet,
  blockers,
  submitDisabled,
  onBackToEdit,
  onRequestSubmit,
}: Pick<GuidedPreviewStepProps, "submitDisabled" | "onBackToEdit" | "onRequestSubmit"> & {
  readonly blockers: number;
  readonly emptySet: boolean;
}): JSX.Element {
  const t = useTranslations("guided");
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Button type="button" variant="outline" onClick={onBackToEdit}>
        {t("preview.backToEdit")}
      </Button>
      {emptySet ? null : (
        <Button type="button" disabled={blockers > 0 || submitDisabled} onClick={onRequestSubmit}>
          {blockers > 0
            ? t("preview.finishIssues", { count: blockers })
            : t("preview.confirmAndSubmit")}
        </Button>
      )}
    </div>
  );
}

export function GuidedPreviewStep(props: GuidedPreviewStepProps): JSX.Element {
  const { model, readiness, onBackToEdit, onRequestSubmit } = props;
  const t = useTranslations("guided");
  return (
    <section
      aria-label={t("preview.sectionLabel")}
      data-testid="guided-preview-step"
      className="space-y-4"
    >
      <div>
        <PreviewHeading />
        <StatusOverviewColumnHeadings periods={model.periods} />
        <PreviewUnits {...props} />
      </div>

      <PreviewReadinessPanel {...props} />

      <PreviewActions
        emptySet={model.units.length === 0}
        blockers={readiness.blockingIssues.length}
        submitDisabled={props.submitDisabled}
        onBackToEdit={props.onReturn ?? onBackToEdit}
        onRequestSubmit={onRequestSubmit}
      />
    </section>
  );
}
