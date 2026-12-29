"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogTitle,
} from "@weeklyreport/ui/components/ui/dialog";
import { type JSX, useRef, useState } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { usePhone } from "../../../../shared/hooks/viewport/use-phone";
import { ChoiceMenu } from "../../../../shared/ui/forms/choice-menu";
import { planOutcomeId } from "../../model/stage-ownership/status-overview-lineage";
import type { PlanVerdict } from "../../model/status-overview-next-step/status-overview-verdict";
import type {
  VerdictHandler,
  VerdictSubject,
} from "../status-overview-inline-item-editor/status-overview-item-handlers";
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
      return t("vd.co");
    case "next":
      return t("vd.mv");
    case "paused":
      return t("sh.pe");
    case "wont_do":
      return t("ctl.wd");
  }
}

interface VerdictOption {
  readonly value: PlanVerdict;
  readonly label: string;
  readonly icon: JSX.Element;
}

/** The answers of a list field, in the words every surface uses for them. */
export function useVerdictOptions(verdicts: readonly PlanVerdict[]): readonly VerdictOption[] {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  return verdicts.map((verdict) => ({
    value: verdict,
    label: verdictLabel(verdict, t, tc),
    icon: <VerdictIcon verdict={verdict} />,
  }));
}

interface VerdictChoiceProps {
  readonly item: VerdictSubject;
  readonly verdict: PlanVerdict;
  readonly busy: boolean;
  readonly onChoose: (verdict: PlanVerdict) => void;
}

function VerdictChoice({ item, verdict, busy, onChoose }: VerdictChoiceProps) {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  return (
    <Button
      variant="bare"
      type="button"
      disabled={busy}
      id={verdict === "done" ? planOutcomeId(item) : undefined}
      data-plan-outcome={verdict === "done" ? "" : undefined}
      className="inline-flex min-h-[var(--touch-target-min)] items-center gap-1 rounded-md border border-border bg-card px-2 text-compact font-semibold hover:bg-muted"
      onClick={() => {
        onChoose(verdict);
      }}
    >
      <VerdictIcon verdict={verdict} />
      {verdictLabel(verdict, t, tc)}
    </Button>
  );
}

function VerdictMenu({ item, busy, onChoose }: Omit<VerdictChoiceProps, "verdict">) {
  const t = useTranslations("leadOverview");
  return (
    <ChoiceMenu
      label={t("vd.qa", { text: item.text })}
      placeholder={t("vd.q")}
      options={useVerdictOptions(VERDICT_ORDER)}
      disabled={busy}
      trigger={{ id: planOutcomeId(item), "data-plan-outcome": "" }}
      onChoose={onChoose}
    />
  );
}

interface VerdictButtonsProps extends Omit<VerdictChoiceProps, "verdict"> {
  readonly compact: boolean;
  readonly rail: React.RefObject<HTMLDivElement | null>;
}

function VerdictButtons({ item, busy, rail, compact, onChoose }: VerdictButtonsProps) {
  const t = useTranslations("leadOverview");
  if (compact)
    return (
      <div ref={rail}>
        <VerdictMenu item={item} busy={busy} onChoose={onChoose} />
      </div>
    );
  return (
    <div ref={rail} role="group" aria-label={t("vd.qa", { text: item.text })} className="min-w-0">
      <p className="text-sm font-semibold">{t("vd.q")}</p>
      <div className="flex flex-wrap gap-2">
        {VERDICT_ORDER.map((verdict) => (
          <VerdictChoice
            key={verdict}
            item={item}
            verdict={verdict}
            busy={busy}
            onChoose={onChoose}
          />
        ))}
      </div>
    </div>
  );
}

function useVerdictRecord(item: VerdictSubject, onVerdict: VerdictHandler, onDecided: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const record = async (verdict: PlanVerdict, reason?: string) => {
    setBusy(true);
    setError(null);
    const failure = await onVerdict(item, verdict, reason);
    setBusy(false);
    if (failure === null) onDecided();
    else setError(failure);
  };
  return { busy, error, setError, record };
}

function useVerdictFlow(item: VerdictSubject, onVerdict: VerdictHandler, onDecided: () => void) {
  const [asking, setAsking] = useState<ReasonVerdict | null>(null);
  const rail = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const { busy, error, setError, record } = useVerdictRecord(item, onVerdict, () => {
    setAsking(null);
    onDecided();
  });
  const choose = (verdict: PlanVerdict) => {
    if (needsReason(verdict)) {
      const buttons = rail.current?.querySelectorAll("button");
      opener.current = buttons?.[buttons.length === 1 ? 0 : VERDICT_ORDER.indexOf(verdict)] ?? null;
      setError(null);
      setAsking(verdict);
    } else void record(verdict);
  };
  const cancel = () => {
    setAsking(null);
    setError(null);
  };
  return { asking, busy, error, rail, opener, record, choose, cancel };
}

interface AskingReasonProps {
  readonly item: VerdictSubject;
  readonly asking: ReasonVerdict;
  readonly flow: ReturnType<typeof useVerdictFlow>;
}

function useReasonDismiss(flow: AskingReasonProps["flow"]) {
  const panel = useRef<HTMLDivElement>(null);
  const cancel = () => {
    if (flow.busy) return;
    const field = panel.current?.querySelector("input");
    if (field?.value.trim()) field.focus();
    else flow.cancel();
  };
  return { panel, cancel };
}

interface ReasonTitleProps {
  readonly label: string;
  readonly verdict: string;
  readonly text: string;
}

function ReasonTitle({ label, verdict, text }: ReasonTitleProps) {
  const t = useTranslations("leadOverview");
  if (!usePhone()) return <DialogTitle className="mb-3 pr-10">{label}</DialogTitle>;
  return (
    <DialogTitle className="mb-3" aria-label={label}>
      {/* Body padding (5), heading (8) and gap (1) leave one unit below the close button (2 + 11). */}
      <span className="block min-h-8 pe-10">{t("vd.reasonTitle", { label: verdict })}</span>
      <span className="mt-1 block text-sm leading-snug font-normal">{text}</span>
    </DialogTitle>
  );
}

function AskingReason({ item, asking, flow }: AskingReasonProps) {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const { panel, cancel } = useReasonDismiss(flow);
  const verdict = verdictLabel(asking, t, tc);
  const label = t("vd.rl", { label: verdict, text: item.text });
  return (
    <Dialog open onOpenChange={cancel}>
      <DialogContent
        ref={panel}
        pending={flow.busy}
        restoreFocusRef={flow.opener}
        aria-describedby={undefined}
      >
        <DialogBody className="py-5">
          <ReasonTitle label={label} verdict={verdict} text={item.text} />
          <ReasonRow
            label={label}
            placeholder={asking === "paused" ? t("sh.pr2") : t("sh.rs")}
            busy={flow.busy}
            error={flow.error}
            onSubmit={(reason) => void flow.record(asking, reason)}
            onCancel={cancel}
          />
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

interface VerdictRailProps {
  readonly item: VerdictSubject;
  readonly onVerdict: VerdictHandler;
  readonly onDecided: () => void;
  /** One field beside the record that opens the list of answers. */
  readonly compact?: boolean;
  readonly disabled?: boolean;
}

/**
 * One-action verdict for a prior-week item still awaiting a decision. Paused
 * and Won't do ask for a one-line reason first. The rail is always visible: it
 * is the item's pending work, not a secondary action.
 */
export function VerdictRail(props: VerdictRailProps): JSX.Element {
  const { item, onVerdict, onDecided, disabled = false } = props;
  const phone = usePhone();
  const compact = props.compact === true || phone;
  const flow = useVerdictFlow(item, onVerdict, onDecided);
  const { asking, busy, error } = flow;
  return (
    <div className={compact ? "min-w-0" : "order-last w-full min-w-0"}>
      <VerdictButtons
        item={item}
        busy={busy || disabled}
        rail={flow.rail}
        compact={compact}
        onChoose={flow.choose}
      />
      {asking !== null && <AskingReason item={item} asking={asking} flow={flow} />}
      {asking !== null || error === null ? null : (
        <p role="alert" className="text-compact text-[var(--color-destructive)]">
          {error}
        </p>
      )}
    </div>
  );
}
