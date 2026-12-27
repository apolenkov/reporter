import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { type CSSProperties, Fragment, type JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { PersonName } from "../../../../shared/ui/layout/person-name";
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

// The visible separator travels inside each non-last stage box: the
// non-breaking space glues the middot to the stage end, so a wrapped stage
// never strands it past the column edge, and the plain space between the boxes
// carries the line break. The middot is aria-hidden, so the sr-only comma
// keeps the stages apart for screen readers.
const VISUAL_STAGE_SEPARATOR = `\u00A0${STAGE_SEPARATOR.trim()}`;

// One box per stage: the box wraps at the stage's own spaces, and
// `overflow-wrap: anywhere` shrinks its min-content too, so a word wider than
// the column breaks inside the box instead of inflating the wrapper over the
// neighbour. The wrapper in `Gutter` carries the width cap.
function StageBoxes({ stages }: { readonly stages: readonly string[] }): JSX.Element {
  return (
    <>
      {stages.map((name, index) => (
        <Fragment key={name}>
          <span className="inline-block max-w-full [overflow-wrap:anywhere]">
            {name}
            {index < stages.length - 1 ? (
              <>
                <span className="sr-only">,</span>
                <span aria-hidden="true">{VISUAL_STAGE_SEPARATOR}</span>
              </>
            ) : null}
          </span>
          {index < stages.length - 1 ? " " : null}
        </Fragment>
      ))}
    </>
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
        <span className="min-w-0 max-w-full text-compact font-semibold text-[var(--color-foreground)]">
          <StageBoxes stages={stage.split(STAGE_SEPARATOR)} />
        </span>
      ) : null}
      {owner ? (
        <span className="text-xs font-medium text-[var(--color-muted-foreground)]">
          <PersonName name={owner} />
        </span>
      ) : null}
    </span>
  );
}

// On phones the spacer spans rank, rail and two gaps (1.25 + 0.1875 + 1 rem).
// It yields to the label when the remaining width is too small.
export const STATUS_ALIGNMENT =
  "flex min-w-0 justify-start pt-px max-sm:mb-2 max-sm:before:w-[2.4375rem] sm:justify-end";

export function StatusBadge({ status }: { readonly status: StatusBadgeStatus }): JSX.Element {
  const tc = useTranslations("common");
  const cfg = STATUS_BADGE[status];
  const labelKey = STATUS_BADGE_KEYS[status];
  return (
    <span className={STATUS_ALIGNMENT}>
      <Badge
        tone="plain"
        className={`max-w-full max-sm:shrink-0 whitespace-normal [overflow-wrap:normal] bg-[var(--status-badge-bg)] ${status === "planned" ? "md:px-1.5" : ""}`}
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
