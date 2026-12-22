"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import { shortItemLabel } from "../../../../../../shared/lib/format/short-label";
import { stageDisplayList } from "../../../../../../shared/lib/format/stage-label";
import {
  type StatusOverviewItem,
  type VerdictHandler,
  VerdictRail,
} from "../../../../../report-sections";
import type { OpenWorkRegisterItem } from "../lead-status-overview-2/open-work-register-model";
import type { CarryCandidate } from "./guided-weekly-model";

const STATUS_KEY = {
  in_progress: "inProgress",
  paused: "paused",
  postponed: "postponed",
  planned: "planned",
  done: "done",
} as const;

function statusDisplayLabel(
  status: CarryCandidate["workflowStatus"],
  t: AppTranslator<"common">,
): string {
  return t(`progress.${STATUS_KEY[status]}`);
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
  const t = useTranslations("guided");
  const target =
    confirmTarget === "current" ? t("carry.targetThisWeek") : t("carry.targetNextWeek");
  return (
    <div
      role="group"
      aria-label={t("carry.confirmGroup")}
      className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--color-primary)]/30 bg-[var(--color-card)] px-3 py-2 text-sm"
    >
      <span>{t("carry.confirmText", { count: selectedCount, target })}</span>
      <div className="flex items-center gap-2">
        <Button type="button" size="sm" disabled={busy} onClick={onConfirmCarry}>
          {t("carry.confirmAction")}
        </Button>
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onCancelConfirm}>
          {t("carry.cancelAction")}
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
  const t = useTranslations("guided");
  return (
    <div className="flex flex-wrap items-center gap-2">
      {selectedCount < eligibleCount && (
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onSelectAll}>
          {t("carry.selectAll", { count: eligibleCount })}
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
            {t("carry.toThisWeek", { count: selectedCount })}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => onRequestCarry("next")}
          >
            {t("carry.toNextWeek", { count: selectedCount })}
          </Button>
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onClear}>
            {t("carry.clear")}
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
  const t = useTranslations("guided");
  if (eligibleCount === 0) return null;
  return (
    <div className="space-y-2 border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <p className="text-sm text-[var(--color-foreground)]">
            {selectedCount === 0
              ? t("carry.selectHint")
              : t("carry.selectedOf", { selected: selectedCount, total: eligibleCount })}
          </p>
          <p className="text-compact text-[var(--color-muted-foreground)]">{t("carry.explain")}</p>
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
  const t = useTranslations("common");
  const tg = useTranslations("guided");
  const locale = useAppLocale();
  return (
    <div className="min-w-0 flex-1 space-y-1">
      <p className="break-words text-sm font-semibold text-[var(--color-foreground)]">
        {candidate.text}
      </p>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--color-muted-foreground)]">
        <span>{candidate.unitName}</span>
        <span>·</span>
        <span>{statusDisplayLabel(candidate.workflowStatus, t)}</span>
        {candidate.stageNames.length > 0 && (
          <>
            <span>·</span>
            <span>{stageDisplayList(candidate.stageNames, locale)}</span>
          </>
        )}
        <span>·</span>
        <span>{candidate.periodLabel}</span>
      </p>
      {candidate.pausedReason ? (
        <p className="break-words text-compact text-[var(--color-muted-foreground)]">
          {tg("carry.pauseReason", { reason: candidate.pausedReason })}
        </p>
      ) : null}
      {candidate.carryDisabledReason ? (
        <p
          id={`carry-reason-${candidate.stableId}`}
          className="break-words text-compact text-[var(--color-muted-foreground)]"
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
  const t = useTranslations("guided");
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
                aria-label={t("carry.selectLabel", { text: candidate.text })}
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
