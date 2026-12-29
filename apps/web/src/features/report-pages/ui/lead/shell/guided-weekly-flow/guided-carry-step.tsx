"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import { ENTRY_ACTION_CLASS } from "../../../../../../shared/ui/layout/entry-action";
import { CarriedItemsList } from "../guided-weekly-state/guided-carried-list";
import type { OpenWorkRegisterItem } from "../lead-status-overview-2/open-work-register/open-work-register-model";
import { CarryActionBar } from "./carry-batch/guided-carry-action-bar";
import { CarryLoadingRows } from "./carry-batch/guided-carry-loading-rows";
import { useAnswerFocus } from "./carry-batch/use-answer-focus";
import type { AnswerRow, CarryAnswers } from "./carry-batch/use-carry-answers";
import { CandidateRow } from "./guided-carry-parts";
import type { CarriedSummaryItem, CarryCandidate } from "./guided-weekly-model";

interface GuidedCarryStepProps {
  readonly candidates: readonly CarryCandidate[];
  readonly carriedItems: readonly CarriedSummaryItem[];
  readonly failureMessage?: string | null | undefined;
  readonly previousPlanNotice?: string | undefined;
  /** The marked rows a shared answer takes. */
  readonly markedIds: readonly string[];
  readonly selectedIds: ReadonlySet<string>;
  readonly allMarkableSelected: boolean;
  readonly writingIds: ReadonlySet<string>;
  // A shared answer is being written: nothing else can start.
  readonly busy: boolean;
  // Earlier weeks are still being read.
  readonly historyLoading?: boolean;
  // The read failed: the notice above states it and offers the retry.
  readonly historyFailed?: boolean;
  readonly actionsDisabled: boolean;
  readonly onToggleSelected: (stableId: string) => void;
  readonly onSelectAllRows: (mark: boolean) => void;
  readonly onAnswer: AnswerRow;
  readonly onAnswerMarked: CarryAnswers["answerMarked"];
  readonly onOpenWork: (item: OpenWorkRegisterItem) => void;
  readonly onContinue: () => void;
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

function CarryStepFooter({
  onContinue,
  primary,
}: {
  readonly onContinue: () => void;
  readonly primary: boolean;
}): JSX.Element {
  const t = useTranslations("guided");
  return (
    <div className="flex justify-end p-4">
      <Button
        type="button"
        variant={primary ? "default" : "outline"}
        size="sm"
        className={ENTRY_ACTION_CLASS}
        onClick={onContinue}
      >
        {t("carry.continue")}
      </Button>
    </div>
  );
}

function CarryRows(props: GuidedCarryStepProps): JSX.Element | null {
  const { candidates, busy, actionsDisabled, writingIds } = props;
  const t = useTranslations("guided");
  if (candidates.length === 0) return null;
  return (
    <ul aria-label={t("carry.listLabel")}>
      {candidates.map((candidate) => (
        <CandidateRow
          key={candidate.stableId}
          candidate={candidate}
          disabled={busy || actionsDisabled || writingIds.has(candidate.stableId)}
          selected={props.selectedIds.has(candidate.stableId)}
          onToggleSelected={() => {
            props.onToggleSelected(candidate.stableId);
          }}
          onAnswer={props.onAnswer}
          onOpenWork={props.onOpenWork}
        />
      ))}
    </ul>
  );
}

function CarryNotice({ text }: { readonly text: string }) {
  return <p className="p-4 text-sm text-muted-foreground">{text}</p>;
}

function CarryBody(props: GuidedCarryStepProps): JSX.Element | null {
  const { candidates, historyLoading = false, historyFailed = false } = props;
  const t = useTranslations("guided");
  if (historyLoading && !historyFailed) return <CarryLoadingRows />;
  if (candidates.length === 0) {
    if (historyFailed) return null;
    return <CarryNotice text={props.previousPlanNotice ?? t("carry.empty")} />;
  }
  return (
    <>
      {props.previousPlanNotice && <CarryNotice text={props.previousPlanNotice} />}
      <CarryActionBar
        selectionCount={props.markedIds.length}
        allMarkableSelected={props.allMarkableSelected}
        disabled={props.busy || props.actionsDisabled}
        onSelectAllRows={props.onSelectAllRows}
        onAnswerMarked={(verdict) => void props.onAnswerMarked(verdict)}
      />
      <CarryRows {...props} />
    </>
  );
}

export function GuidedCarryStep(props: GuidedCarryStepProps): JSX.Element {
  const { candidates, historyLoading = false, historyFailed = false } = props;
  const t = useTranslations("guided");
  const { stepRef, answer, answerMarked } = useAnswerFocus({
    candidates,
    marked: props.markedIds,
    onAnswer: props.onAnswer,
    onAnswerMarked: props.onAnswerMarked,
  });
  return (
    <section
      ref={stepRef}
      tabIndex={-1}
      aria-label={t("carry.sectionLabel")}
      data-testid="guided-carry-step"
      className="overflow-hidden rounded-lg border border-[var(--color-border-subtle)] bg-card shadow-sm print:shadow-none"
    >
      <h2 className="sr-only">{t("carry.title")}</h2>
      <CarryFailures message={props.failureMessage} />
      <CarryBody {...props} onAnswer={answer} onAnswerMarked={answerMarked} />
      {(!historyLoading || historyFailed) && <CarriedItemsList items={props.carriedItems} />}
      <CarryStepFooter
        onContinue={props.onContinue}
        primary={candidates.length === 0 && !historyLoading && !historyFailed}
      />
    </section>
  );
}
