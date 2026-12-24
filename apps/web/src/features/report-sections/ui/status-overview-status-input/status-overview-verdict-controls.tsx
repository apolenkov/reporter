"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, useEffect, useRef, useState } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { RowActions } from "../../../../shared/ui/row-actions/row-actions";
import { planOutcomeId } from "../../model/stage-ownership/status-overview-lineage";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import type { PlanVerdict } from "../../model/status-overview-next-step/status-overview-verdict";
import type { VerdictHandler } from "../status-overview-inline-item-editor/status-overview-item-handlers";
import { VerdictIcon } from "../status-overview-inline-item-editor/status-overview-item-icons";
import { ReasonRow } from "../status-overview-outcome-audit/status-overview-reason-row";

const VERDICT_ORDER: readonly PlanVerdict[] = ["done", "continue", "next", "paused", "wont_do"];

type ReasonVerdict = "paused" | "wont_do";

function needsReason(verdict: PlanVerdict): verdict is ReasonVerdict {
  return verdict === "paused" || verdict === "wont_do";
}

function verdictLabel(
  verdict: PlanVerdict,
  t: AppTranslator<"leadOverview">,
  tc: AppTranslator<"common">,
): string {
  switch (verdict) {
    case "done":
      return tc("progress.done");
    case "continue":
      return tc("progress.inProgress");
    case "next":
      return tc("weeks.next");
    case "paused":
      return t("sh.pe");
    case "wont_do":
      return t("ctl.wd");
  }
}

function VerdictButtons({
  item,
  busy,
  rail,
  compact,
  onChoose,
}: {
  readonly item: StatusOverviewItem;
  readonly busy: boolean;
  readonly compact: boolean;
  readonly rail: React.RefObject<HTMLDivElement | null>;
  readonly onChoose: (verdict: PlanVerdict) => void;
}) {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const shown = compact ? VERDICT_ORDER.filter((verdict) => !needsReason(verdict)) : VERDICT_ORDER;
  return (
    <div ref={rail} role="group" aria-label={t("vd.qa", { text: item.text })} className="min-w-0">
      <p className={compact ? "sr-only" : "text-sm font-semibold"}>{t("vd.q")}</p>
      <div className="flex flex-wrap gap-1">
        {shown.map((verdict) => (
          <Button
            variant="bare"
            type="button"
            key={verdict}
            disabled={busy}
            id={verdict === "done" ? planOutcomeId(item) : undefined}
            data-plan-outcome={verdict === "done" ? "" : undefined}
            className={`inline-flex min-h-[var(--touch-target-min)] items-center gap-1 rounded-md border border-border bg-card px-2 text-compact font-semibold hover:bg-muted ${compact ? "md:min-h-9" : ""}`}
            onClick={() => onChoose(verdict)}
          >
            <VerdictIcon verdict={verdict} />
            {verdictLabel(verdict, t, tc)}
          </Button>
        ))}
        {compact ? (
          <RowActions
            name={item.text}
            items={VERDICT_ORDER.filter(needsReason).map((verdict) => ({
              key: verdict,
              label: verdictLabel(verdict, t, tc),
              disabled: busy,
              onSelect: () => onChoose(verdict),
            }))}
          />
        ) : null}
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
    const index = VERDICT_ORDER.indexOf(cancelled.current);
    cancelled.current = null;
    // A compact rail keeps both reasons behind its last button.
    const buttons = rail.current?.querySelectorAll("button") ?? [];
    buttons[Math.min(index, buttons.length - 1)]?.focus();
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
    if (needsReason(verdict)) {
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
  compact = false,
}: {
  readonly item: StatusOverviewItem;
  readonly onVerdict: VerdictHandler;
  readonly onDecided: () => void;
  /** One line beside the record; the answers that ask for a reason sit in its menu. */
  readonly compact?: boolean;
}): JSX.Element {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const flow = useVerdictFlow(item, onVerdict, onDecided);
  const { asking, busy, error } = flow;
  if (asking !== null)
    return (
      <ReasonRow
        label={t("vd.rl", { label: verdictLabel(asking, t, tc), text: item.text })}
        placeholder={asking === "paused" ? t("sh.pr2") : t("sh.rs")}
        busy={busy}
        error={error}
        onSubmit={(reason) => void flow.record(asking, reason)}
        onCancel={flow.cancel}
      />
    );
  return (
    <div
      className={
        compact ? "min-w-0 sm:shrink-0 [&_button]:rounded-md" : "order-last w-full min-w-0"
      }
    >
      <VerdictButtons
        item={item}
        busy={busy}
        rail={flow.rail}
        compact={compact}
        onChoose={flow.choose}
      />
      {error === null ? null : (
        <p role="alert" className="text-compact text-[var(--color-destructive)]">
          {error}
        </p>
      )}
    </div>
  );
}
