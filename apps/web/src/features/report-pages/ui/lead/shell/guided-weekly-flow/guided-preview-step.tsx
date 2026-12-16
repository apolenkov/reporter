"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import {
  statusLabel,
  statusToneClassName,
} from "../../../../../../shared/lib/status/status-presentation";
import type {
  LeadSubmitReadiness,
  StatusOverviewModel,
  StatusOverviewUnit,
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
  readonly onRequestSubmit: () => void;
}

function itemProgressLabel(
  status: StatusOverviewUnit["columns"]["currentWeek"]["items"][number]["workflowStatus"],
): string {
  switch (status) {
    case "done":
      return "Done";
    case "in_progress":
      return "In progress";
    case "planned":
      return "Not started";
    case "paused":
      return "Paused";
    case "postponed":
      return "Postponed";
  }
}

function PreviewUnitCard({ unit }: { readonly unit: StatusOverviewUnit }) {
  const currentItems = unit.columns.currentWeek.items.filter((item) => item.resolution === null);
  const nextItems = unit.columns.nextWeek.items.filter((item) => item.resolution === null);
  return (
    <article className="border-t border-[var(--color-border-subtle)] pt-4 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-base font-semibold text-[var(--color-foreground)]">{unit.name}</h3>
        {unit.status === "empty" ? (
          <span className="inline-flex items-center rounded-[var(--radius-pill)] border border-[var(--color-border)] bg-[var(--color-muted)] px-2 py-0.5 text-xs font-medium text-[var(--color-muted-foreground)]">
            Not set (On Track on submit)
          </span>
        ) : (
          <span
            className={`inline-flex items-center rounded-[var(--radius-pill)] border px-2 py-0.5 text-xs font-semibold ${statusToneClassName(unit.status)}`}
          >
            {statusLabel(unit.status, "screen")}
          </span>
        )}
      </div>

      <div className="mt-2 grid gap-4 md:grid-cols-2">
        <div>
          <h4 className="text-xs font-bold uppercase tracking-[0.06em] text-[var(--color-muted-foreground)]">
            This week ({currentItems.length})
          </h4>
          {currentItems.length === 0 ? (
            <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">No items yet.</p>
          ) : (
            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-[var(--color-foreground)]">
              {currentItems.map((item) => (
                <li key={item.key} className="break-words">
                  <span className="font-medium">[{itemProgressLabel(item.workflowStatus)}]</span>{" "}
                  {item.text}
                  {item.stageNames.length > 0 ? (
                    <span className="ml-1 text-xs text-[var(--color-muted-foreground)]">
                      ({item.stageNames.join(", ")})
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h4 className="text-xs font-bold uppercase tracking-[0.06em] text-[var(--color-muted-foreground)]">
            Next week ({nextItems.length})
          </h4>
          {nextItems.length === 0 ? (
            <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">Nothing planned.</p>
          ) : (
            <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-[var(--color-foreground)]">
              {nextItems.map((item) => (
                <li key={item.key} className="break-words">
                  {item.text}
                  {item.stageNames.length > 0 ? (
                    <span className="ml-1 text-xs text-[var(--color-muted-foreground)]">
                      ({item.stageNames.join(", ")})
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {(unit.records?.length ?? 0) > 0 && (
        <ul className="mt-3 space-y-1 text-xs text-[var(--color-muted-foreground)]">
          {unit.records?.map((record) => (
            <li key={record.key} className="break-words">
              <strong className="text-[var(--color-foreground)]">
                {record.kind === "risk" ? "Risk" : "Decision"}:
              </strong>{" "}
              {record.text}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

function submitButtonLabel(blockers: number): string {
  if (blockers <= 0) return "Confirm and submit";
  return `Finish ${String(blockers)} ${blockers === 1 ? "issue" : "issues"} first`;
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

export function GuidedPreviewStep({
  model,
  readiness,
  hasUnansweredPlans,
  pendingInput,
  submitDisabled,
  onBackToEdit,
  onRequestSubmit,
}: GuidedPreviewStepProps): JSX.Element {
  const activeUnits = model.units.filter((unit) => !unit.historical);
  const blockers = readiness.blockingIssues.length;
  const periodHeading =
    model.periods.currentWeek.trim().length > 0
      ? model.periods.currentWeek
      : "Current reporting period";

  return (
    <section
      aria-label="Report preview before submission"
      data-testid="guided-preview-step"
      className="space-y-4"
    >
      <div className="card-surface rounded-[var(--radius)] border border-[var(--color-border-strong)] bg-[var(--color-card)] p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-[var(--color-border-subtle)] pb-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-[var(--color-muted-foreground)]">
              Preview · Head view (read-only)
            </p>
            <h2 className="mt-0.5 text-lg font-semibold text-[var(--color-primary)]">
              {periodHeading}
            </h2>
            <p className="mt-0.5 text-sm text-[var(--color-muted-foreground)]">
              This is how your section will appear to leadership. Your draft stays editable until
              you confirm submission.
            </p>
          </div>
          <Button type="button" variant="outline" onClick={onBackToEdit}>
            Back to edit draft
          </Button>
        </div>

        {activeUnits.length === 0 ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            No reporting units are available for this period.
          </p>
        ) : (
          <div className="space-y-4">
            {activeUnits.map((unit) => (
              <PreviewUnitCard key={unit.key} unit={unit} />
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
          Back to edit draft
        </Button>
        <Button type="button" disabled={blockers > 0 || submitDisabled} onClick={onRequestSubmit}>
          {submitButtonLabel(blockers)}
        </Button>
      </div>
    </section>
  );
}
