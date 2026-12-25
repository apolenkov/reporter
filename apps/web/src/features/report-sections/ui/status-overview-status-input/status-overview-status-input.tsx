"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, type KeyboardEvent, type RefObject, useRef } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import {
  ReasonRow,
  useFocusWhenIdle,
} from "../status-overview-outcome-audit/status-overview-reason-row";

export interface StatusInputFlow {
  readonly asking: "paused" | "done" | null;
  readonly busy: boolean;
  readonly error: string | null;
  readonly pause: (reason: string) => void;
  readonly finish: () => void;
  readonly cancel: () => void;
}

function cancelOnEscape(event: KeyboardEvent, flow: StatusInputFlow): void {
  if (event.key !== "Escape" || flow.busy) return;
  event.preventDefault();
  event.stopPropagation();
  flow.cancel();
}

function escapeCanceller(flow: StatusInputFlow): (event: KeyboardEvent) => void {
  return (event) => {
    cancelOnEscape(event, flow);
  };
}

interface CompletionActionsProps {
  readonly flow: StatusInputFlow;
  readonly firstRef: RefObject<HTMLButtonElement | null>;
}

function CompletionActions({ flow, firstRef }: CompletionActionsProps) {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const cancelKey = escapeCanceller(flow);
  return (
    <div className="flex flex-wrap gap-1">
      <Button
        ref={firstRef}
        type="button"
        variant="ghost"
        size="touch"
        disabled={flow.busy}
        onClick={flow.finish}
        onKeyDown={cancelKey}
      >
        {t("in.cm")}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="touch"
        disabled={flow.busy}
        onClick={flow.cancel}
        onKeyDown={cancelKey}
      >
        {tc("actions.cancel")}
      </Button>
    </div>
  );
}

function CompletionChoice({ flow }: { readonly flow: StatusInputFlow }) {
  const t = useTranslations("leadOverview");
  const firstAction = useRef<HTMLButtonElement>(null);
  useFocusWhenIdle(firstAction, flow.busy);
  return (
    <div
      role="group"
      aria-busy={flow.busy}
      aria-label={t("in.rg")}
      data-testid="overview-status-next-step"
      className="min-w-0 space-y-1"
    >
      <p className="text-sm">{t("in.mp")}</p>
      <CompletionActions flow={flow} firstRef={firstAction} />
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
