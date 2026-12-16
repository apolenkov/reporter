"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import { shortItemLabel } from "../../../../../../shared/lib/format/short-label";
import {
  type StatusOverviewItem,
  type VerdictHandler,
  VerdictRail,
} from "../../../../../report-sections";
import type { OpenWorkRegisterItem } from "../lead-status-overview-2/open-work-register-model";
import type { CarryCandidate } from "./guided-weekly-model";

function statusDisplayLabel(status: CarryCandidate["workflowStatus"]): string {
  switch (status) {
    case "in_progress":
      return "In progress";
    case "paused":
      return "Paused";
    case "postponed":
      return "Postponed";
    case "planned":
      return "Planned";
    case "done":
      return "Done";
  }
}

function CarryConfirmBanner({
  selectedCount,
  confirmTarget,
  busy,
  onConfirmCarry,
  onCancelConfirm,
}: {
  readonly selectedCount: number;
  readonly confirmTarget: "current" | "next";
  readonly busy: boolean;
  readonly onConfirmCarry: () => void;
  readonly onCancelConfirm: () => void;
}) {
  return (
    <div
      role="group"
      aria-label="Confirm carry over"
      className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--color-primary)]/30 bg-[var(--color-card)] px-3 py-2 text-sm"
    >
      <span>
        Carry <strong>{selectedCount}</strong> {selectedCount === 1 ? "item" : "items"} into{" "}
        <strong>{confirmTarget === "current" ? "This week" : "Next week"}</strong>? Last week stays
        read-only and duplicates are skipped. Because carried items come from a published report,
        you can edit, move, or close them later in Step 2 — you cannot delete them or undo this
        carry.
      </span>
      <div className="flex items-center gap-2">
        <Button type="button" size="sm" disabled={busy} onClick={onConfirmCarry}>
          Confirm carry
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onCancelConfirm}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

function CarryToolbarActions({
  eligibleCount,
  selectedCount,
  busy,
  onSelectAll,
  onClear,
  onRequestCarry,
}: {
  readonly eligibleCount: number;
  readonly selectedCount: number;
  readonly busy: boolean;
  readonly onSelectAll: () => void;
  readonly onClear: () => void;
  readonly onRequestCarry: (target: "current" | "next") => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {selectedCount < eligibleCount && (
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onSelectAll}>
          Select all ({eligibleCount})
        </Button>
      )}
      {selectedCount > 0 && (
        <>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={busy}
            onClick={() => onRequestCarry("current")}
          >
            Carry to This week ({selectedCount})
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => onRequestCarry("next")}
          >
            Carry to Next week ({selectedCount})
          </Button>
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onClear}>
            Clear
          </Button>
        </>
      )}
    </div>
  );
}

export function CarrySelectionToolbar({
  eligibleCount,
  selectedCount,
  confirmTarget,
  busy,
  onSelectAll,
  onClear,
  onRequestCarry,
  onConfirmCarry,
  onCancelConfirm,
}: {
  readonly eligibleCount: number;
  readonly selectedCount: number;
  readonly confirmTarget: "current" | "next" | null;
  readonly busy: boolean;
  readonly onSelectAll: () => void;
  readonly onClear: () => void;
  readonly onRequestCarry: (target: "current" | "next") => void;
  readonly onConfirmCarry: () => void;
  readonly onCancelConfirm: () => void;
}): JSX.Element | null {
  if (eligibleCount === 0) return null;
  return (
    <div className="space-y-2 border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <p className="text-sm text-[var(--color-foreground)]">
            {selectedCount === 0 ? (
              <>
                Select unfinished items to carry without overwriting your draft. Last week stays
                read-only.
              </>
            ) : (
              <>
                Selected <strong>{selectedCount}</strong> of {eligibleCount}
              </>
            )}
          </p>
          <p className="text-xs text-[var(--color-muted-foreground)]">
            Checkboxes copy items into This week or Next week; &ldquo;How did it go?&rdquo; records
            a final outcome (Done, Paused, Won&apos;t do) for a single prior plan.
          </p>
        </div>
        <CarryToolbarActions
          eligibleCount={eligibleCount}
          selectedCount={selectedCount}
          busy={busy}
          onSelectAll={onSelectAll}
          onClear={onClear}
          onRequestCarry={onRequestCarry}
        />
      </div>
      {confirmTarget !== null && selectedCount > 0 && (
        <CarryConfirmBanner
          selectedCount={selectedCount}
          confirmTarget={confirmTarget}
          busy={busy}
          onConfirmCarry={onConfirmCarry}
          onCancelConfirm={onCancelConfirm}
        />
      )}
    </div>
  );
}

function CandidateDetails({ candidate }: { readonly candidate: CarryCandidate }) {
  return (
    <div className="min-w-0 flex-1 space-y-1">
      <p className="break-words text-sm font-semibold text-[var(--color-foreground)]">
        {candidate.text}
      </p>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--color-muted-foreground)]">
        <span>{candidate.unitName}</span>
        <span>·</span>
        <span>{statusDisplayLabel(candidate.workflowStatus)}</span>
        {candidate.stageNames.length > 0 && (
          <>
            <span>·</span>
            <span>{candidate.stageNames.join(", ")}</span>
          </>
        )}
        <span>·</span>
        <span>{candidate.periodLabel}</span>
      </p>
      {candidate.pausedReason ? (
        <p className="break-words text-xs text-[var(--color-muted-foreground)]">
          Pause reason: {candidate.pausedReason}
        </p>
      ) : null}
      {candidate.carryDisabledReason ? (
        <p
          id={`carry-reason-${candidate.stableId}`}
          className="break-words text-xs text-[var(--color-muted-foreground)]"
        >
          {candidate.carryDisabledReason}
        </p>
      ) : null}
    </div>
  );
}

export function CandidateRow({
  candidate,
  checked,
  disabled,
  onToggle,
  onVerdict,
  onKeptNext,
  onOpenWork,
}: {
  readonly candidate: CarryCandidate;
  readonly checked: boolean;
  readonly disabled: boolean;
  readonly onToggle: (stableId: string) => void;
  readonly onVerdict: VerdictHandler;
  readonly onKeptNext: (item: StatusOverviewItem) => void;
  readonly onOpenWork: (item: OpenWorkRegisterItem) => void;
}): JSX.Element {
  const overviewItem = candidate.overviewItem;
  const openWorkItem = candidate.openWorkItem;
  const handleVerdict: VerdictHandler = async (item, verdict, reason) => {
    const failure = await onVerdict(item, verdict, reason);
    if (failure === null && verdict === "next") onKeptNext(item);
    return failure;
  };
  return (
    <li className="border-b border-[var(--color-border-subtle)] px-4 py-3 last:border-b-0">
      <div
        data-overview-item-preview=""
        className="flex flex-col items-start gap-2.5 sm:flex-row sm:flex-wrap sm:justify-between sm:gap-3"
      >
        <div className="flex w-full min-w-0 flex-1 items-start gap-3 sm:w-auto">
          {(candidate.batchEligible || candidate.carryDisabledReason) && (
            <span className="flex min-h-[var(--touch-target-min)] min-w-[var(--touch-target-min)] -ml-2 -mt-1 shrink-0 items-start justify-center pt-2">
              <input
                type="checkbox"
                checked={candidate.batchEligible && checked}
                disabled={disabled || !candidate.batchEligible}
                aria-label={`Select to carry: ${candidate.text}`}
                aria-describedby={
                  candidate.carryDisabledReason ? `carry-reason-${candidate.stableId}` : undefined
                }
                onChange={() => onToggle(candidate.stableId)}
                className="relative size-4 cursor-pointer accent-[var(--color-primary)] disabled:cursor-not-allowed disabled:opacity-45 before:absolute before:-inset-[14px] before:content-['']"
              />
            </span>
          )}
          <CandidateDetails candidate={candidate} />
        </div>
        {candidate.source === "open-work" && openWorkItem ? (
          <div className="pl-9 sm:shrink-0 sm:pl-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              aria-label={`${openWorkItem.action.label}: ${shortItemLabel(candidate.text)}, ${candidate.periodLabel}`}
              onClick={() => onOpenWork(openWorkItem)}
            >
              {openWorkItem.action.label}
            </Button>
          </div>
        ) : null}
        {candidate.source === "prior-plan" && overviewItem ? (
          <VerdictRail item={overviewItem} onVerdict={handleVerdict} onDecided={() => undefined} />
        ) : null}
      </div>
    </li>
  );
}
