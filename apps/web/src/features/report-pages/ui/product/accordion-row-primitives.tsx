import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { STATUS_BADGE, type StatusBadgeStatus } from "./accordion-tokens";

export { Rail } from "../../../../shared/ui/report-shell/rail";

const STATUS_BADGE_KEYS = {
  blocked: "statuses.blocked",
  "at-risk": "statuses.atRisk",
  "in-progress": "progress.inProgress",
  completed: "progress.done",
  planned: "progress.planned",
  paused: "progress.paused",
  postponed: "progress.postponed",
} as const;

// Gold priority badge shown beside item text while keeping 1., 2., 3. row order numbers intact.
export function RankMark({ rank }: { readonly rank: number }): JSX.Element {
  const t = useTranslations("headReports");
  const label = t("accordion.priority", { rank });
  return (
    <span
      className="mt-0.5 inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums leading-none"
      style={{
        background: "var(--color-brand-gold)",
        color: "var(--color-foreground)",
      }}
      title={label}
    >
      {label}
    </span>
  );
}

// Stage and author share the mobile row above the item content.
export function Gutter({
  stage,
  owner,
}: {
  readonly stage: string;
  readonly owner: string;
}): JSX.Element {
  return (
    <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 pt-px sm:flex-col sm:items-start sm:gap-x-0">
      {stage ? (
        <span className="text-[12.5px] font-semibold text-[var(--color-foreground)] [overflow-wrap:anywhere]">
          {stage}
        </span>
      ) : null}
      {owner ? (
        <span className="text-xs font-medium tabular-nums text-[var(--color-muted-foreground)]">
          {owner}
        </span>
      ) : null}
    </span>
  );
}

export function StatusBadge({ status }: { readonly status: StatusBadgeStatus }): JSX.Element {
  const tc = useTranslations("common");
  const cfg = STATUS_BADGE[status];
  const labelKey = STATUS_BADGE_KEYS[status];
  return (
    <span className="flex justify-start pt-px sm:justify-end">
      <span
        className="whitespace-nowrap rounded-[var(--radius-pill)] px-2.5 py-0.5 text-xs font-semibold"
        style={{ background: cfg.bg, color: cfg.fg }}
      >
        {tc(labelKey)}
      </span>
    </span>
  );
}

export function SectionHeader({
  title,
  count,
}: {
  readonly title: string;
  readonly count: string;
}): JSX.Element {
  return (
    <div className="mb-3">
      <span className="text-[12px] font-bold uppercase tracking-[0.14em] text-[var(--color-foreground)]">
        {title}
      </span>
      <span className="ml-2 text-[12px] font-medium tabular-nums text-[var(--color-muted-foreground)]">
        {count}
      </span>
    </div>
  );
}
