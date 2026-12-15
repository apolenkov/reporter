"use client";

import { type JSX, useEffect, useRef, useState } from "react";

import { planOutcomeId } from "../../model/stage-ownership/status-overview-lineage";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import type { PlanVerdict } from "../../model/status-overview-next-step/status-overview-verdict";
import type { VerdictHandler } from "../status-overview-inline-item-editor/status-overview-item-handlers";
import { VerdictIcon } from "../status-overview-inline-item-editor/status-overview-item-icons";
import { ReasonRow } from "../status-overview-outcome-audit/status-overview-reason-row";

const VERDICT_LABEL: Readonly<Record<PlanVerdict, string>> = {
  done: "Done",
  continue: "In progress",
  next: "Next week",
  paused: "Paused…",
  wont_do: "Won’t do…",
};

type ReasonVerdict = "paused" | "wont_do";

const REASON_PROMPT: Readonly<Record<ReasonVerdict, string>> = {
  paused: "Pause reason",
  wont_do: "Reason",
};

function VerdictButtons({
  item,
  busy,
  rail,
  onChoose,
}: {
  readonly item: StatusOverviewItem;
  readonly busy: boolean;
  readonly rail: React.RefObject<HTMLDivElement | null>;
  readonly onChoose: (verdict: PlanVerdict) => void;
}) {
  return (
    <div ref={rail} role="group" aria-label={`How did it go? ${item.text}`} className="min-w-0">
      <p className="text-sm font-semibold">How did it go?</p>
      <div className="flex flex-wrap gap-1">
        {(Object.keys(VERDICT_LABEL) as PlanVerdict[]).map((verdict) => (
          <button
            type="button"
            key={verdict}
            disabled={busy}
            id={verdict === "done" ? planOutcomeId(item) : undefined}
            data-plan-outcome={verdict === "done" ? "" : undefined}
            className="inline-flex min-h-[var(--touch-target-min)] items-center gap-1 rounded-md border border-border bg-card px-2 text-xs font-semibold hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => onChoose(verdict)}
          >
            <VerdictIcon verdict={verdict} />
            {VERDICT_LABEL[verdict]}
          </button>
        ))}
      </div>
    </div>
  );
}
function useVerdictFlow(
  item: StatusOverviewItem,
  onVerdict: VerdictHandler,
  onDecided: () => void,
) {
  const [asking, setAsking] = useState<ReasonVerdict | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rail = useRef<HTMLDivElement>(null);
  const cancelled = useRef<ReasonVerdict | null>(null);
  // Cancelling swaps the reason row back for the rail: focus returns to the
  // control that opened it instead of dropping to the page.
  useEffect(() => {
    if (asking !== null || cancelled.current === null) return;
    const index = Object.keys(VERDICT_LABEL).indexOf(cancelled.current);
    cancelled.current = null;
    rail.current?.querySelectorAll("button")[index]?.focus();
  }, [asking]);
  const record = async (verdict: PlanVerdict, reason?: string) => {
    setBusy(true);
    setError(null);
    const failure = await onVerdict(item, verdict, reason);
    setBusy(false);
    if (failure === null) onDecided();
    else setError(failure);
  };
  const choose = (verdict: PlanVerdict) => {
    if (verdict === "paused" || verdict === "wont_do") {
      setError(null);
      setAsking(verdict);
    } else void record(verdict);
  };
  const cancel = (value = "") => {
    if (value.trim()) {
      rail.current?.querySelector("input")?.focus();
      return;
    }
    cancelled.current = asking;
    setAsking(null);
    setError(null);
  };
  return { asking, busy, error, rail, record, choose, cancel };
}

/**
 * One-action verdict for a prior-week item still awaiting a decision. Paused
 * and Won't do ask for a one-line reason first. The rail is always visible: it
 * is the item's pending work, not a secondary action.
 */
export function VerdictRail({
  item,
  onVerdict,
  onDecided,
}: {
  readonly item: StatusOverviewItem;
  readonly onVerdict: VerdictHandler;
  readonly onDecided: () => void;
}): JSX.Element {
  const flow = useVerdictFlow(item, onVerdict, onDecided);
  const { asking, busy, error } = flow;
  if (asking !== null)
    return (
      <ReasonRow
        label={`${VERDICT_LABEL[asking]} reason — ${item.text}`}
        placeholder={REASON_PROMPT[asking]}
        busy={busy}
        error={error}
        onSubmit={(reason) => void flow.record(asking, reason)}
        onCancel={flow.cancel}
      />
    );
  return (
    <div className="order-last w-full min-w-0">
      <VerdictButtons item={item} busy={busy} rail={flow.rail} onChoose={flow.choose} />
      {error === null ? null : (
        <p role="alert" className="text-xs text-[var(--color-destructive)]">
          {error}
        </p>
      )}
    </div>
  );
}
