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
        <strong>{confirmTarget === "current" ? "This week" : "Next week"}</strong>? Last week&apos;s
        report stays read-only and duplicates are skipped. Carried items stay linked to last week
        and can be edited, moved, or resolved in Step 2.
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
          <Button type="button" size="sm" disabled={busy} onClick={() => onRequestCarry("current")}>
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
        className="flex flex-wrap items-start justify-between gap-3"
      >
        <div className="flex min-w-0 flex-1 items-start gap-2">
          {candidate.batchEligible && (
            <label className="-ml-2 -mt-1 flex min-h-[var(--touch-target-min)] min-w-[var(--touch-target-min)] shrink-0 cursor-pointer items-start justify-center pt-2">
              <input
                type="checkbox"
                checked={checked}
                disabled={disabled}
                aria-label={`Select to carry: ${candidate.text}`}
                onChange={() => onToggle(candidate.stableId)}
                className="size-4 accent-[var(--color-primary)]"
              />
            </label>
          )}
          <CandidateDetails candidate={candidate} />
        </div>
        {candidate.source === "open-work" && openWorkItem ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            aria-label={`${openWorkItem.action.label}: ${shortItemLabel(candidate.text)}, ${candidate.periodLabel}`}
            onClick={() => onOpenWork(openWorkItem)}
          >
            {openWorkItem.action.label}
          </Button>
        ) : null}
        {candidate.source === "prior-plan" && overviewItem ? (
          <VerdictRail item={overviewItem} onVerdict={handleVerdict} onDecided={() => undefined} />
        ) : null}
      </div>
    </li>
  );
}
