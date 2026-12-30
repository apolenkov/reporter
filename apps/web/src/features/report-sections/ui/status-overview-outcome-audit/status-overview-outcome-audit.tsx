import { Button } from "@weeklyreport/ui/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@weeklyreport/ui/components/ui/popover";
import { History } from "lucide-react";
import type { JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";

type OutcomeKey = "done" | "continue" | "plan_next" | "promote" | "restore" | "wont_do";

function outcomeLabel(outcome: OutcomeKey, t: AppTranslator<"leadOverview">): string {
  switch (outcome) {
    case "done":
      return t("au.o.d");
    case "continue":
      return t("au.o.c");
    case "plan_next":
      return t("au.o.pn");
    case "promote":
      return t("au.o.pr");
    case "restore":
      return t("au.o.rs");
    case "wont_do":
      return t("au.o.wd");
  }
}

function auditTimestamp(occurredAt: string): string {
  return occurredAt.replace("T", " ").replace(/:\d{2}(?:\.\d+)?Z$/, " UTC");
}

// A transition that replaced the result keeps the superseded text in the
// event's before-state; surface it instead of leaving only a transition label.
function supersededText(event: {
  readonly afterState: { readonly text?: string | null };
  readonly beforeState: { readonly text?: string | null };
}): string | null {
  const before = event.beforeState.text?.trim() ?? "";
  if (before === "" || before === event.afterState.text?.trim()) return null;
  return before;
}

function AuditEvent({
  event,
  t,
}: {
  readonly event: StatusOverviewItem["outcomeHistory"][number];
  readonly t: AppTranslator<"leadOverview">;
}): JSX.Element {
  const previous = supersededText(event);
  return (
    <li className="break-words">
      {t("au.eb", {
        label: outcomeLabel(event.outcome, t),
        actor: event.actorName,
        time: auditTimestamp(event.occurredAt),
      })}
      {event.reason ? t("au.rS", { reason: event.reason }) : ""}
      {previous ? t("au.pS", { text: previous }) : ""}
    </li>
  );
}

// The resolution keeps its own audit line whenever history omits its event.
function UnlistedResolution({
  item,
  t,
}: {
  readonly item: StatusOverviewItem;
  readonly t: AppTranslator<"leadOverview">;
}): JSX.Element | null {
  const resolution = item.resolution;
  if (!resolution || item.outcomeHistory.some((event) => event.id === resolution.eventId))
    return null;
  return (
    <li className="break-words">
      {t("au.rb", {
        actor: resolution.actorName,
        time: auditTimestamp(resolution.occurredAt),
      })}
    </li>
  );
}

function AuditPopover({
  title,
  count,
  children,
}: {
  readonly title: string;
  readonly count: number;
  readonly children: JSX.Element;
}): JSX.Element {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="bare" type="button" aria-label={[title, count || null].join(" ").trim()}>
          <History aria-hidden="true" className="size-4" />
          {count > 0 && count}
        </Button>
      </PopoverTrigger>
      <PopoverContent aria-label={title} side="top" className="max-h-72 overflow-auto text-sm">
        {children}
      </PopoverContent>
    </Popover>
  );
}

interface OutcomeAuditProps {
  readonly item: StatusOverviewItem;
  readonly compact?: boolean;
}

export function hasOutcomeHistory(item: StatusOverviewItem): boolean {
  return item.resolution !== null || item.outcomeHistory.length > 0;
}

export function OutcomeHistory({ item }: Pick<OutcomeAuditProps, "item">): JSX.Element {
  const t = useTranslations("leadOverview");
  return (
    <ul className="space-y-2 pb-1">
      {item.outcomeHistory.map((event) => (
        <AuditEvent key={event.id} event={event} t={t} />
      ))}
      <UnlistedResolution item={item} t={t} />
    </ul>
  );
}

export function OutcomeAudit({ item, compact }: OutcomeAuditProps): JSX.Element | null {
  const t = useTranslations("leadOverview");
  if (!hasOutcomeHistory(item)) return null;
  const events = item.outcomeHistory;
  const list = <OutcomeHistory item={item} />;
  if (compact)
    return (
      <AuditPopover title={t("au.h")} count={events.length}>
        {list}
      </AuditPopover>
    );
  return (
    <details className="text-compact text-[var(--color-muted-foreground)]">
      <summary className="flex min-h-[var(--touch-target-min)] cursor-pointer items-center gap-1 rounded-[var(--radius-sm)] font-medium text-[var(--color-primary)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]">
        <span>{t("au.h")}</span>
        {events.length > 0 ? <span>{events.length}</span> : null}
      </summary>
      {list}
    </details>
  );
}
