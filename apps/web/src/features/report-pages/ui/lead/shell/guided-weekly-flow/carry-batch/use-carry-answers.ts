"use client";

import { useEffect, useRef, useState } from "react";

import { type AppTranslator, useTranslations } from "../../../../../../../i18n/provider";
import type { PlanVerdict, VerdictHandler } from "../../../../../../report-sections";
import { markedRows } from "../../guided-weekly-state/guided-flow-lists";
import {
  answerFinished,
  answerSignature,
  answerStarted,
  differentAnswer,
  type FlowUpdate,
  receiptSequence,
  type ReportFlowState,
  writingIds,
} from "../../guided-weekly-state/guided-flow-state";
import { useEditorSettle } from "../../retained-record-copy-form/use-editor-settle";
import type { ReadyEditor } from "../../use-open-work-register/use-overview-controller";
import type { CarryCandidate } from "../guided-weekly-model";

interface CarryAnswersArgs {
  readonly reportId: string;
  readonly editor: ReadyEditor | null;
  readonly candidates: readonly CarryCandidate[];
  readonly active: ReportFlowState;
  readonly update: FlowUpdate;
  readonly onVerdict: VerdictHandler;
}

/** Answers one row; resolves to a failure message, or null once the save is confirmed. */
export type AnswerRow = (
  candidate: CarryCandidate,
  verdict: PlanVerdict,
  reason?: string,
) => Promise<string | null>;

export interface CarryAnswers {
  readonly answer: AnswerRow;
  /** Gives every marked row one answer; resolves to the row it stopped at, if any. */
  readonly answerMarked: (verdict: PlanVerdict) => Promise<string | null>;
  readonly carryBusy: boolean;
  readonly writingIds: ReadonlySet<string>;
}

// Answers are written one after another, whichever control they come from.
function useAnswerQueue({ reportId, update }: CarryAnswersArgs) {
  const last = useRef<Promise<unknown>>(Promise.resolve());
  return <T>(job: () => Promise<T>): Promise<T> => {
    const run = last.current.then(() => {
      // Clear feedback once per user action, not between rows of a shared answer.
      update(reportId, () => ({ differentAnswer: null, stoppedBatch: null }));
      return job();
    });
    last.current = run.catch(() => undefined);
    return run;
  };
}

const isIdle = (ready: ReadyEditor): boolean =>
  !ready.outcomes.pending && !ready.draft.autosave.isInFlight;

// A save without the server's reply waits for the lead to repeat it.
const isSaveLost = ({ draft }: ReadyEditor): boolean =>
  draft.saveRecovery !== null && draft.saveRecovery.phase !== "pending";

const LOST_SAVE_WATCH_MS = 600_000;

type Until = (
  predicate: (editor: ReadyEditor) => boolean,
  timeoutMs?: number,
) => Promise<ReadyEditor | null>;

// The write itself ends only after that repeated save, so the refusal is read
// from the draft: the row says it at once and a shared answer stops here.
async function endOf(
  writing: Promise<string | null>,
  until: Until,
  lost: string,
): Promise<string | null> {
  const write = { ended: false };
  const ended = writing.finally(() => {
    write.ended = true;
  });
  const refused = until((ready) => write.ended || isSaveLost(ready), LOST_SAVE_WATCH_MS);
  return Promise.race([ended, refused.then((ready) => (ready ? lost : ended))]);
}

// A change that is not saved yet goes first: an answer on top of it could be lost with it.
const earlierLoss = (editor: ReadyEditor | null, t: AppTranslator<"leadErrors">): string | null =>
  editor && isSaveLost(editor) ? t("verdict.saveFirst") : null;

// A refresh can close a row while it is waiting behind an earlier command.
function useQueuedRow({ reportId, candidates, update }: CarryAnswersArgs) {
  const open = useRef({ reportId, candidates });
  useEffect(() => {
    open.current = { reportId, candidates };
  }, [reportId, candidates]);
  return (candidate: CarryCandidate, verdict: PlanVerdict, settled: ReadyEditor | null) => {
    if (open.current.reportId !== reportId) return "changed";
    if (open.current.candidates.some((row) => row.stableId === candidate.stableId)) return "open";
    const conflict = differentAnswer(settled, candidate, verdict);
    if (conflict) update(reportId, () => ({ differentAnswer: conflict }));
    return "closed";
  };
}

// Each write starts from the draft the previous one has left.
function useAnswerWriter(args: CarryAnswersArgs): AnswerRow {
  const { reportId, editor, update, onVerdict } = args;
  const t = useTranslations("leadErrors");
  const { until, latest } = useEditorSettle(editor);
  const queuedRow = useQueuedRow(args);
  return async (candidate, verdict, reason) => {
    const settled = await until((ready) => isIdle(ready) || isSaveLost(ready));
    const status = queuedRow(candidate, verdict, settled);
    if (status === "changed") return t("verdict.waitForUpdate");
    if (status === "closed") return null;
    update(reportId, answerStarted(candidate));
    const blocked = settled ? earlierLoss(latest.current, t) : t("verdict.waitForUpdate");
    const before = answerSignature(settled, candidate.stableId);
    const failure =
      blocked ??
      (await endOf(onVerdict(candidate.subject, verdict, reason), until, t("verdict.saveLost")));
    const refusedAt =
      failure === null ? null : { sequence: receiptSequence(latest.current), before, verdict };
    update(reportId, answerFinished({ candidate, verdict, refusedAt }));
    return failure;
  };
}

interface MarkedAnswer {
  readonly rows: readonly CarryCandidate[];
  readonly verdict: PlanVerdict;
  readonly write: AnswerRow;
}

// The first refusal stops the rest: what is written stays, the other marks remain.
async function writeInTurn({ rows, verdict, write }: MarkedAnswer) {
  for (const row of rows) {
    const reason = await write(row, verdict);
    if (reason !== null) return { stableId: row.stableId, text: row.text, reason };
  }
  return null;
}

export function useCarryAnswers(args: CarryAnswersArgs): CarryAnswers {
  const { reportId, candidates, active, update } = args;
  const inTurn = useAnswerQueue(args);
  const write = useAnswerWriter(args);
  const [runningReport, setRunningReport] = useState<string | null>(null);
  const answerMarked = async (verdict: PlanVerdict) => {
    const rows = markedRows(candidates, active);
    setRunningReport(reportId);
    const stoppedBatch = await inTurn(() => writeInTurn({ rows, verdict, write }));
    update(reportId, () => ({ stoppedBatch }));
    setRunningReport(null);
    return stoppedBatch?.stableId ?? null;
  };
  return {
    answer: (candidate, verdict, reason) => inTurn(() => write(candidate, verdict, reason)),
    answerMarked,
    carryBusy: runningReport === reportId,
    writingIds: writingIds(active),
  };
}
