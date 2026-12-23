"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, useEffect, useRef } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import { ReasonRow } from "../status-overview-outcome-audit/status-overview-reason-row";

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
    return () => {
      cancelAnimationFrame(frame);
    };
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
        <Button
          ref={firstAction}
          type="button"
          variant="ghost"
          size="touch"
          disabled={flow.busy}
          onClick={flow.finish}
        >
          {t("in.cm")}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="touch"
          disabled={flow.busy}
          onClick={flow.cancel}
        >
          {tc("actions.cancel")}
        </Button>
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
