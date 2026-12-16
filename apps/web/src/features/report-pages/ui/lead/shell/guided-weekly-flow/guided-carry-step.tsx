"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, useState } from "react";

import type { StatusOverviewItem, VerdictHandler } from "../../../../../report-sections";
import type { OpenWorkRegisterItem } from "../lead-status-overview-2/open-work-register-model";
import { CandidateRow, CarrySelectionToolbar } from "./guided-carry-parts";
import type { CarryCandidate } from "./guided-weekly-model";

interface GuidedCarryStepProps {
  readonly candidates: readonly CarryCandidate[];
  readonly busy: boolean;
  readonly actionsDisabled: boolean;
  readonly onBatchCarry: (
    candidates: readonly CarryCandidate[],
    targetWeek: "current" | "next",
  ) => Promise<boolean>;
  readonly onVerdict: VerdictHandler;
  readonly onKeptNext: (item: StatusOverviewItem) => void;
  readonly onOpenWork: (item: OpenWorkRegisterItem) => void;
  readonly onContinue: () => void;
}

function CarryStepHeader({ onContinue }: { readonly onContinue: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-surface-hover)] px-4 py-3">
      <div>
        <h2 className="text-base font-semibold text-[var(--color-foreground)]">
          Carry from last week
        </h2>
        <p className="text-xs text-[var(--color-muted-foreground)]">
          Answer prior plans or carry unfinished items into this week&apos;s draft.
        </p>
      </div>
      <Button type="button" onClick={onContinue}>
        Continue to Step 2: Write &amp; plan
      </Button>
    </div>
  );
}

export function GuidedCarryStep({
  candidates,
  busy,
  actionsDisabled,
  onBatchCarry,
  onVerdict,
  onKeptNext,
  onOpenWork,
  onContinue,
}: GuidedCarryStepProps): JSX.Element {
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [confirmTarget, setConfirmTarget] = useState<"current" | "next" | null>(null);

  const eligible = candidates.filter((entry) => entry.batchEligible);
  const activeSelected = eligible.filter((entry) => selectedIds.has(entry.stableId));
  const disabled = busy || actionsDisabled;

  const toggle = (stableId: string) => {
    setConfirmTarget(null);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(stableId)) next.delete(stableId);
      else next.add(stableId);
      return next;
    });
  };

  const confirmCarry = async () => {
    if (!confirmTarget || activeSelected.length === 0) return;
    const saved = await onBatchCarry(activeSelected, confirmTarget);
    if (saved) {
      setSelectedIds(new Set());
      setConfirmTarget(null);
    }
  };

  return (
    <section
      aria-label="Carry from last week"
      data-testid="guided-carry-step"
      className="card-surface overflow-hidden rounded-[var(--radius)] border border-[var(--color-border-strong)] bg-[var(--color-card)]"
    >
      <CarryStepHeader onContinue={onContinue} />
      <CarrySelectionToolbar
        eligibleCount={eligible.length}
        selectedCount={activeSelected.length}
        confirmTarget={confirmTarget}
        busy={disabled}
        onSelectAll={() => {
          setConfirmTarget(null);
          setSelectedIds(new Set(eligible.map((entry) => entry.stableId)));
        }}
        onClear={() => {
          setConfirmTarget(null);
          setSelectedIds(new Set());
        }}
        onRequestCarry={(target) => setConfirmTarget(target)}
        onConfirmCarry={() => void confirmCarry()}
        onCancelConfirm={() => setConfirmTarget(null)}
      />
      {candidates.length === 0 ? (
        <div className="px-4 py-6 text-sm text-[var(--color-muted-foreground)]">
          No unfinished items remain from last week. Continue to Step 2 to write this week&apos;s
          report and next week&apos;s plan.
        </div>
      ) : (
        <ul aria-label="Unfinished items from last week">
          {candidates.map((candidate) => (
            <CandidateRow
              key={candidate.id}
              candidate={candidate}
              checked={selectedIds.has(candidate.stableId)}
              disabled={disabled}
              onToggle={toggle}
              onVerdict={onVerdict}
              onKeptNext={onKeptNext}
              onOpenWork={onOpenWork}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
