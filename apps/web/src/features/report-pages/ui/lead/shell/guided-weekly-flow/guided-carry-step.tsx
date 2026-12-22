"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, useState } from "react";

import { useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import { stageDisplayList } from "../../../../../../shared/lib/format/stage-label";
import type { StatusOverviewItem, VerdictHandler } from "../../../../../report-sections";
import type { OpenWorkRegisterItem } from "../lead-status-overview-2/open-work-register-model";
import { CandidateRow, CarrySelectionToolbar } from "./guided-carry-parts";
import type { CarriedSummaryItem, CarryCandidate } from "./guided-weekly-model";

interface GuidedCarryStepProps {
  readonly candidates: readonly CarryCandidate[];
  readonly carriedItems: readonly CarriedSummaryItem[];
  readonly busy: boolean;
  readonly actionsDisabled: boolean;
  readonly onBatchCarry: (
    candidates: readonly CarryCandidate[],
    targetWeek: "current" | "next",
  ) => Promise<readonly string[]>;
  readonly onVerdict: VerdictHandler;
  readonly onKeptNext: (item: StatusOverviewItem) => void;
  readonly onOpenWork: (item: OpenWorkRegisterItem) => void;
  readonly onContinue: () => void;
}

function CarryStepHeader({ onContinue }: { readonly onContinue: () => void }) {
  const t = useTranslations("guided");
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-surface-hover)] px-4 py-3">
      <div>
        <h2 className="text-base font-semibold text-[var(--color-foreground)]">
          {t("carry.title")}
        </h2>
        <p className="text-compact text-[var(--color-muted-foreground)]">{t("carry.hint")}</p>
      </div>
      <Button type="button" onClick={onContinue}>
        {t("carry.continue")}
      </Button>
    </div>
  );
}

function CarryCandidateList({
  candidates,
  selectedIds,
  disabled,
  onToggle,
  onVerdict,
  onKeptNext,
  onOpenWork,
}: {
  readonly candidates: readonly CarryCandidate[];
  readonly selectedIds: ReadonlySet<string>;
  readonly disabled: boolean;
  readonly onToggle: (stableId: string) => void;
  readonly onVerdict: VerdictHandler;
  readonly onKeptNext: (item: StatusOverviewItem) => void;
  readonly onOpenWork: (item: OpenWorkRegisterItem) => void;
}) {
  const t = useTranslations("guided");
  if (candidates.length === 0) {
    return (
      <div className="px-4 py-6 text-sm text-[var(--color-muted-foreground)]">
        {t("carry.empty")}
      </div>
    );
  }
  return (
    <ul aria-label={t("carry.listLabel")}>
      {candidates.map((candidate) => (
        <CandidateRow
          key={candidate.id}
          candidate={candidate}
          checked={selectedIds.has(candidate.stableId)}
          disabled={disabled}
          onToggle={onToggle}
          onVerdict={onVerdict}
          onKeptNext={onKeptNext}
          onOpenWork={onOpenWork}
        />
      ))}
    </ul>
  );
}

function CarriedItemsList({ items }: { readonly items: readonly CarriedSummaryItem[] }) {
  const t = useTranslations("guided");
  const locale = useAppLocale();
  if (items.length === 0) return null;
  return (
    <div
      data-testid="guided-carried-summary"
      className="border-t border-[var(--color-border)] bg-[var(--color-surface-muted)]/70 px-4 py-3"
    >
      <h3 className="text-xs font-bold uppercase tracking-[0.06em] text-[var(--color-muted-foreground)]">
        {t("carry.carriedTitle", { count: items.length })}
      </h3>
      <ul aria-label={t("carry.carriedListLabel")} className="mt-2 space-y-2">
        {items.map((item) => (
          <li
            key={`${item.stableId}:${item.destination}`}
            className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--color-border-subtle)] bg-[var(--color-card)] px-3 py-2 text-sm"
          >
            <div className="min-w-0 flex-1">
              <p className="break-words font-medium text-[var(--color-foreground)]">{item.text}</p>
              <p className="text-xs text-[var(--color-muted-foreground)]">
                {item.unitName}
                {item.stageNames.length > 0
                  ? ` · ${stageDisplayList(item.stageNames, locale)}`
                  : ""}
              </p>
            </div>
            <span className="shrink-0 rounded-[var(--radius-pill)] border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-2.5 py-0.5 text-xs font-semibold text-[var(--color-foreground)]">
              {item.destination === "current" ? t("carry.inThisWeek") : t("carry.inNextWeek")}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function GuidedCarryStep({
  candidates,
  carriedItems,
  busy,
  actionsDisabled,
  onBatchCarry,
  onVerdict,
  onKeptNext,
  onOpenWork,
  onContinue,
}: GuidedCarryStepProps): JSX.Element {
  const t = useTranslations("guided");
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
    const carriedIds = await onBatchCarry(activeSelected, confirmTarget);
    if (carriedIds.length > 0) {
      const carried = new Set(carriedIds);
      setSelectedIds((prev) => new Set([...prev].filter((id) => !carried.has(id))));
      setConfirmTarget(null);
    }
  };

  return (
    <section
      aria-label={t("carry.sectionLabel")}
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
      <CarryCandidateList
        candidates={candidates}
        selectedIds={selectedIds}
        disabled={disabled}
        onToggle={toggle}
        onVerdict={onVerdict}
        onKeptNext={onKeptNext}
        onOpenWork={onOpenWork}
      />
      <CarriedItemsList items={carriedItems} />
    </section>
  );
}
