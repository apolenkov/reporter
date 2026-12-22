"use client";

import { type JSX, useEffect, useRef } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import { ReasonRow } from "../status-overview-outcome-audit/status-overview-reason-row";

const ACTION_CLASS =
  "min-h-[var(--touch-target-min)] rounded-[var(--radius-sm)] px-2 text-sm text-[var(--color-primary)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] disabled:opacity-50";

export interface StatusInputFlow {
  readonly asking: "paused" | "done" | null;
  readonly busy: boolean;
  readonly error: string | null;
  readonly pause: (reason: string) => void;
  readonly finish: () => void;
  readonly cancel: () => void;
}

function CompletionChoice({ flow }: { readonly flow: StatusInputFlow }) {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const firstAction = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (flow.busy) return;
    firstAction.current?.focus();
    const frame = requestAnimationFrame(() => firstAction.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [flow.busy]);
  return (
    <div
      role="group"
      aria-busy={flow.busy}
      aria-label={t("in.rg")}
      data-testid="overview-status-next-step"
      className="min-w-0 space-y-1"
      onKeyDown={(event) => {
        if (event.key === "Escape" && !flow.busy) {
          event.preventDefault();
          event.stopPropagation();
          flow.cancel();
        }
      }}
    >
      <p className="text-sm">{t("in.mp")}</p>
      <div className="flex flex-wrap gap-1">
        <button
          ref={firstAction}
          type="button"
          disabled={flow.busy}
          onClick={flow.finish}
          className={ACTION_CLASS}
        >
          {t("in.cm")}
        </button>
        <button type="button" disabled={flow.busy} onClick={flow.cancel} className={ACTION_CLASS}>
          {tc("actions.cancel")}
        </button>
      </div>
      {flow.error ? (
        <p role="alert" className="text-compact text-[var(--color-destructive)]">
          {flow.error}
        </p>
      ) : null}
    </div>
  );
}

export function StatusInput({
  item,
  flow,
}: {
  readonly item: StatusOverviewItem;
  readonly flow: StatusInputFlow;
}): JSX.Element | null {
  const t = useTranslations("leadOverview");
  if (flow.asking === "paused")
    return (
      <ReasonRow
        label={t("in.pl", { text: item.text })}
        placeholder={t("sh.pr2")}
        busy={flow.busy}
        error={flow.error}
        onSubmit={flow.pause}
        onCancel={flow.cancel}
      />
    );
  if (flow.asking === "done") return <CompletionChoice flow={flow} />;
  return flow.error ? (
    <p role="alert" className="text-compact text-[var(--color-destructive)]">
      {flow.error}
    </p>
  ) : null;
}
