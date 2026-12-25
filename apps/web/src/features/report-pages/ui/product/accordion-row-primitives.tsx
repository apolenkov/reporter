import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { type CSSProperties, Fragment, type JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { STAGE_SEPARATOR } from "../../../report-sections";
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
    <span className="mt-0.5 inline-flex shrink-0 items-center rounded-full bg-[var(--color-brand-gold)] px-2 py-0.5 text-xs font-semibold leading-none text-[var(--color-foreground)]">
      {label}
    </span>
  );
}

// Stage and author share the mobile row above the item content. The line may
// break only after a separator: the non-breaking space keeps the middot with
// the stage before it, so no line starts with a dangling dot. A stage wraps at
// its own spaces and a word wider than the column breaks inside its box, so
// the text never spills over the neighbour. The visible middot is aria-hidden,
// so the sr-only comma keeps the stages apart for screen readers.
const VISUAL_STAGE_SEPARATOR = `\u00A0${STAGE_SEPARATOR.trimStart()}`;

export function Gutter({
  stage,
  owner,
}: {
  readonly stage: string;
  readonly owner: string;
}): JSX.Element {
  const stages = stage.split(STAGE_SEPARATOR);
  return (
    <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 pt-px sm:flex-col sm:items-start sm:gap-x-0">
      {stage ? (
        <span className="text-compact font-semibold text-[var(--color-foreground)]">
          {stages.map((name, index) => (
            <Fragment key={name}>
              {index > 0 ? <span className="sr-only">{", "}</span> : null}
              {index > 0 ? <span aria-hidden="true">{VISUAL_STAGE_SEPARATOR}</span> : null}
              <span className="inline-block max-w-full [overflow-wrap:break-word]">{name}</span>
            </Fragment>
          ))}
        </span>
      ) : null}
      {owner ? (
        <span className="text-xs font-medium text-[var(--color-muted-foreground)]">{owner}</span>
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
      <Badge
        tone="plain"
        className="whitespace-nowrap bg-[var(--status-badge-bg)]"
        style={{ "--status-badge-bg": cfg.bg, color: cfg.fg } as CSSProperties}
      >
        {tc(labelKey)}
      </Badge>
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
      <span className="text-xs font-bold uppercase tracking-[0.14em] text-[var(--color-foreground)]">
        {title}
      </span>
      <span className="ml-2 text-xs font-medium text-[var(--color-muted-foreground)]">{count}</span>
    </div>
  );
}
