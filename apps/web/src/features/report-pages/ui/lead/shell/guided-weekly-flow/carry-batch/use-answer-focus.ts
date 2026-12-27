"use client";

import { type RefObject, useEffect, useRef, useState } from "react";

import { cursorIsFree } from "../../../../../../../shared/lib/keyboard/cursor-is-free";
import type { CarryCandidate } from "../guided-weekly-model";
import type { AnswerRow, CarryAnswers } from "./use-carry-answers";

interface Landing {
  // Rows to land on, the best one first; a row that is gone is skipped.
  readonly rowIds: readonly string[];
  readonly origin: Element | null;
}

// The rows below the answered one, then the rows above it, the nearest first.
function neighbours(candidates: readonly CarryCandidate[], stableId: string): readonly string[] {
  const ids = candidates.map((candidate) => candidate.stableId);
  const at = ids.indexOf(stableId);
  return [...ids.slice(at + 1), ...ids.slice(0, Math.max(at, 0)).reverse()];
}

function rowControl(step: HTMLElement, stableId: string): HTMLElement | null {
  const row = [...step.querySelectorAll<HTMLElement>("[data-carry-row]")].find(
    (candidate) => candidate.dataset.carryRow === stableId,
  );
  if (!row) return null;
  return (
    row.querySelector<HTMLElement>('input[name="status-reason"]') ??
    row.querySelector<HTMLElement>("button:not(:disabled)")
  );
}

function landingTarget(step: HTMLElement, rowIds: readonly string[]): HTMLElement {
  for (const stableId of rowIds) {
    const control = rowControl(step, stableId);
    if (control) return control;
  }
  return step.querySelector<HTMLElement>('[data-testid="guided-carried-summary"]') ?? step;
}

interface AnswerFocus extends Pick<CarryAnswers, "answer" | "answerMarked"> {
  readonly stepRef: RefObject<HTMLElement | null>;
}

interface AnswerFocusArgs {
  readonly candidates: readonly CarryCandidate[];
  readonly marked: readonly string[];
  readonly onAnswer: AnswerRow;
  readonly onAnswerMarked: CarryAnswers["answerMarked"];
}

/**
 * An answered row takes the focused field with it, so the cursor goes on to the
 * next row, or to the summary after the last one. A refused answer gets it back.
 * A cursor that the lead has already put elsewhere stays there.
 */
export function useAnswerFocus(args: AnswerFocusArgs): AnswerFocus {
  const { candidates, onAnswer, onAnswerMarked } = args;
  const stepRef = useRef<HTMLElement | null>(null);
  const [landing, setLanding] = useState<Landing | null>(null);
  useEffect(() => {
    if (landing === null || !stepRef.current || !cursorIsFree(landing.origin)) return;
    landingTarget(stepRef.current, landing.rowIds).focus();
  }, [landing]);
  const answer: AnswerRow = async (candidate, verdict, reason) => {
    const origin = document.activeElement;
    const after = neighbours(candidates, candidate.stableId);
    const failure = await onAnswer(candidate, verdict, reason);
    setLanding({ rowIds: failure === null ? after : [candidate.stableId], origin });
    return failure;
  };
  const answerMarked: CarryAnswers["answerMarked"] = async (verdict) => {
    const origin = document.activeElement;
    const after = neighbours(candidates, args.marked.at(-1) ?? "");
    const stoppedAt = await onAnswerMarked(verdict);
    setLanding({ rowIds: stoppedAt === null ? after : [stoppedAt], origin });
    return stoppedAt;
  };
  return { stepRef, answer, answerMarked };
}
