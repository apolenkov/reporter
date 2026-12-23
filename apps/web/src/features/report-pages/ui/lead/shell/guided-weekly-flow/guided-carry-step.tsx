"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, type RefObject, useEffect, useRef, useState } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import { stageDisplayList } from "../../../../../../shared/lib/format/stage-label";
import type { StatusOverviewItem, VerdictHandler } from "../../../../../report-sections";
import type { OpenWorkRegisterItem } from "../lead-status-overview-2/open-work-register-model";
import { CandidateRow } from "./guided-carry-parts";
import { type CarryApplyResult, destinationChoice } from "./guided-weekly-actions";
import type {
  CarriedSummaryItem,
  CarryCandidate,
  CarryDestination,
  CarryTally,
} from "./guided-weekly-model";

interface GuidedCarryStepProps {
  readonly candidates: readonly CarryCandidate[];
  readonly carriedItems: readonly CarriedSummaryItem[];
  readonly choices: Readonly<Record<string, CarryDestination>>;
  readonly pauseReasons: Readonly<Record<string, string>>;
  readonly pauseReasonsChecked: boolean;
  readonly failureMessage?: string | null | undefined;
  readonly tally: CarryTally;
  readonly pendingCount: number;
  readonly busy: boolean;
  readonly actionsDisabled: boolean;
  readonly onChoose: (stableId: string, destination: CarryDestination) => void;
  readonly onPauseReason: (stableId: string, reason: string) => void;
  readonly onChooseAllThisWeek: () => void;
  readonly onApply: () => Promise<CarryApplyResult>;
  readonly onVerdict: VerdictHandler;
  readonly onKeptNext: (item: StatusOverviewItem) => void;
  readonly onOpenWork: (item: OpenWorkRegisterItem) => void;
  readonly onContinue: () => void;
}

function CarryStepHeader({ onContinue }: { readonly onContinue: () => void }): JSX.Element {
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

function CarryTallyLine({ tally }: { readonly tally: CarryTally }): JSX.Element {
  const t = useTranslations("guided");
  return (
    <p
      role="status"
      data-testid="guided-carry-tally"
      className="text-sm font-medium text-[var(--color-foreground)]"
    >
      {t("carry.tallyLabel")}:{" "}
      {t("carry.tally", {
        current: tally.current,
        next: tally.next,
        pause: tally.pause,
      })}
    </p>
  );
}

function CarryWarning(): JSX.Element {
  const t = useTranslations("guided");
  return (
    <p className="max-w-3xl text-compact text-[var(--color-muted-foreground)]">
      {t("carry.warning")}
    </p>
  );
}

function CarryFailures({ message }: { readonly message?: string | null | undefined }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      data-testid="guided-carry-failures"
      className="border-b border-[var(--color-border-subtle)] px-4 py-2 text-sm text-[var(--color-destructive)]"
    >
      {message}
    </p>
  );
}

function CarryActionBar({
  tally,
  pendingCount,
  hasUndecided,
  busy,
  actionsDisabled,
  applyRef,
  onAllToThisWeek,
  onApply,
}: {
  readonly tally: CarryTally;
  readonly pendingCount: number;
  readonly hasUndecided: boolean;
  readonly busy: boolean;
  readonly actionsDisabled: boolean;
  readonly applyRef: RefObject<HTMLButtonElement | null>;
  readonly onAllToThisWeek: () => void;
  readonly onApply: () => void;
}): JSX.Element {
  const t = useTranslations("guided");
  const disabled = busy || actionsDisabled;
  return (
    <div className="space-y-2 border-b border-[var(--color-border-subtle)] bg-[var(--color-surface-muted)] px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-[var(--color-foreground)]">{t("carry.selectedHint")}</p>
        <div className="flex flex-wrap items-center gap-2">
          {hasUndecided && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={onAllToThisWeek}
            >
              {t("carry.allToThisWeek")}
            </Button>
          )}
          <Button
            ref={applyRef}
            type="button"
            size="sm"
            disabled={disabled || pendingCount === 0}
            onClick={onApply}
          >
            {t("carry.apply")}
          </Button>
        </div>
      </div>
      <CarryTallyLine tally={tally} />
      <CarryWarning />
    </div>
  );
}

function carriedDestinationLabel(
  destination: CarriedSummaryItem["destination"],
  t: AppTranslator<"guided">,
): string {
  if (destination === "current") return t("carry.inThisWeek");
  if (destination === "next") return t("carry.inNextWeek");
  return t("carry.inPause");
}

function CarriedItemsList({
  items,
  summaryRef,
}: {
  readonly summaryRef: RefObject<HTMLDivElement | null>;
  readonly items: readonly CarriedSummaryItem[];
}): JSX.Element | null {
  const t = useTranslations("guided");
  const locale = useAppLocale();
  if (items.length === 0) return null;
  return (
    <div
      ref={summaryRef}
      tabIndex={-1}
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
              {carriedDestinationLabel(item.destination, t)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function useApplyFocus(pendingCount: number) {
  const applyRef = useRef<HTMLButtonElement | null>(null);
  const shouldFocus = useRef(pendingCount > 0);
  useEffect(() => {
    if (shouldFocus.current) applyRef.current?.focus();
  }, []);
  return applyRef;
}

// Applying disables the button that had focus, so focus moves to the result: the
// summary after a save, or the first reason field that stopped it. It waits for
// the render that enables the field again.
function useApplyResultFocus(onApply: () => Promise<CarryApplyResult>) {
  const listRef = useRef<HTMLUListElement | null>(null);
  const summaryRef = useRef<HTMLDivElement | null>(null);
  const [result, setResult] = useState<CarryApplyResult | null>(null);
  useEffect(() => {
    if (result?.status === "saved") summaryRef.current?.focus();
    if (result?.status !== "missing-reason") return;
    const fields = listRef.current?.querySelectorAll<HTMLElement>("[data-pause-reason]") ?? [];
    Array.from(fields)
      .find((field) => field.dataset.pauseReason === result.stableId)
      ?.focus();
  }, [result]);
  const apply = async () => setResult(await onApply());
  return { listRef, summaryRef, apply };
}

export function GuidedCarryStep({
  candidates,
  carriedItems,
  choices,
  pauseReasons,
  pauseReasonsChecked,
  failureMessage,
  tally,
  pendingCount,
  busy,
  actionsDisabled,
  onChoose,
  onPauseReason,
  onChooseAllThisWeek,
  onApply,
  onVerdict,
  onKeptNext,
  onOpenWork,
  onContinue,
}: GuidedCarryStepProps): JSX.Element {
  const t = useTranslations("guided");
  const applyRef = useApplyFocus(pendingCount);
  const { listRef, summaryRef, apply } = useApplyResultFocus(onApply);
  const disabled = busy || actionsDisabled;
  // Rows leave the list before the server confirms them: nothing is done until then.
  const settled = !busy && !failureMessage;
  const hasUndecided = candidates.some(
    (candidate) =>
      candidate.source !== "prior-plan" &&
      candidate.batchEligible &&
      candidate.storedDestination === null,
  );
  return (
    <section
      aria-label={t("carry.sectionLabel")}
      data-testid="guided-carry-step"
      className="card-surface overflow-hidden rounded-[var(--radius)] border border-[var(--color-border-strong)] bg-[var(--color-card)]"
    >
      <CarryStepHeader onContinue={onContinue} />
      <CarryFailures message={failureMessage} />
      {candidates.length === 0 ? (
        // With no rows left the write may still be running: its warning stays until it ends.
        (busy || settled) && (
          <div className="px-4 py-6 text-sm text-[var(--color-muted-foreground)]">
            {busy ? <CarryWarning /> : t("carry.empty")}
          </div>
        )
      ) : (
        <>
          <CarryActionBar
            tally={tally}
            pendingCount={pendingCount}
            hasUndecided={hasUndecided}
            busy={busy}
            actionsDisabled={actionsDisabled}
            applyRef={applyRef}
            onAllToThisWeek={onChooseAllThisWeek}
            onApply={() => void apply()}
          />
          <ul ref={listRef} aria-label={t("carry.listLabel")}>
            {candidates.map((candidate) => (
              <CandidateRow
                key={candidate.id}
                candidate={candidate}
                value={destinationChoice(candidate, choices)}
                pauseReason={pauseReasons[candidate.stableId] ?? ""}
                pauseReasonsChecked={pauseReasonsChecked}
                disabled={disabled}
                onChoose={(destination) => onChoose(candidate.stableId, destination)}
                onPauseReason={(reason) => onPauseReason(candidate.stableId, reason)}
                onVerdict={onVerdict}
                onKeptNext={onKeptNext}
                onOpenWork={onOpenWork}
              />
            ))}
          </ul>
        </>
      )}
      <CarriedItemsList items={carriedItems} summaryRef={summaryRef} />
    </section>
  );
}
