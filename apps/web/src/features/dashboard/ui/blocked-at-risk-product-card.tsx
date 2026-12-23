import { Badge } from "@weeklyreport/ui/components/ui/badge";
import type { JSX } from "react";

import { useAppLocale } from "../../../i18n/provider";
import { initialsFromName } from "../../../shared/lib/format/user-initials";
import { statusLabel } from "../../../shared/lib/status/status-presentation";
import { StatusGlyph, UnbackedMarkNote } from "../../../shared/ui/feedback/slide-status-badge";
import { Rail } from "../../../shared/ui/report-shell/rail";
import type { BlockedAtRiskItem, ProductGroup } from "../model/dashboard-escalations";
import { keyIssues } from "../model/dashboard-escalations";

type Severity = BlockedAtRiskItem["severity"];

const CSS_DESTRUCTIVE = "var(--color-destructive)";

// Mirror the ProductAccordion idiom (product-accordion.tsx): blocked is the only
// alarm hue; at-risk is carried by the row's left rail + badge, not a flooded
// fill. Tokens are shared so the dashboard and the report read identically.
const SEVERITY_TONE = {
  blocked: CSS_DESTRUCTIVE,
  "at-risk": "var(--color-status-at-risk-border)",
} as const satisfies Record<Severity, string>;

const AVATAR_CONFIG = {
  blocked: {
    bg: "var(--color-status-blocked-bg)",
    fg: CSS_DESTRUCTIVE,
  },
  "at-risk": { bg: "var(--color-muted)", fg: "var(--color-foreground)" },
} as const satisfies Record<Severity, { bg: string; fg: string }>;

// bg/fg only — the label folds into the canonical status map (statusLabel,
// print variant). The bg/fg pair does not fit the map's single-token tone
// shape, so it stays here, like SEVERITY_TONE and AVATAR_CONFIG.
const SEVERITY_BADGE = {
  blocked: { bg: "var(--color-status-blocked-bg)", fg: CSS_DESTRUCTIVE },
  "at-risk": {
    bg: "var(--color-surface-muted)",
    fg: "var(--color-status-at-risk-fg)",
  },
} as const satisfies Record<Severity, { bg: string; fg: string }>;

// One column grid shared by every issue row so all stage labels share a left
// edge and all descriptions share another, matching the report accordion.
// Narrow screens put the badge beside the stage, or under it when large text
// leaves no room, and the reason on its own full-width row; from sm the columns are: status rail | gutter (stage + assignee) | description | badge.
const ROW_GRID =
  "grid grid-cols-[0.1875rem_minmax(0,1fr)] items-start gap-x-3.5 gap-y-1 sm:grid-cols-[0.1875rem_minmax(0,7.25rem)_minmax(0,1fr)_auto]";

// A product's worst severity drives its avatar + header dot: blocked if any of
// its issues is blocked, otherwise at-risk.
function groupSeverity(group: ProductGroup): Severity {
  return group.items.some((item) => item.severity === "blocked") ? "blocked" : "at-risk";
}

// Distinct assignees in first-appearance order for the header sub-line.
function assigneeLine(group: ProductGroup): string {
  return [...new Set(group.items.map((item) => item.assignee))].join(" · ");
}

function IssueRow({ item }: { readonly item: BlockedAtRiskItem }) {
  const locale = useAppLocale();
  const badge = SEVERITY_BADGE[item.severity];
  return (
    <div className={ROW_GRID} data-blocked-row={item.severity}>
      <Rail tone={SEVERITY_TONE[item.severity]} className="row-span-2 sm:row-span-1" />
      <span className="col-start-2 row-start-1 flex min-w-0 flex-wrap items-start gap-x-3.5 gap-y-1 sm:contents">
        <span className="flex min-w-0 grow basis-28 flex-col gap-0.5 pt-px sm:col-start-2 sm:row-start-1">
          <span className="hyphens-auto break-words text-compact font-semibold text-[var(--color-foreground)]">
            {item.stage}
          </span>
          <span className="break-words text-xs font-medium text-[var(--color-muted-foreground)]">
            {item.assignee}
          </span>
        </span>
        <span className="flex justify-end pt-px sm:col-start-4 sm:row-start-1">
          <Badge
            tone="plain"
            className="gap-1 whitespace-nowrap"
            style={{ background: badge.bg, color: badge.fg }}
          >
            <StatusGlyph status={item.severity} className="size-3" />
            {statusLabel(item.severity, "screen", locale)}
          </Badge>
        </span>
      </span>
      <span className="col-start-2 row-start-2 pt-px text-sm leading-snug text-[var(--color-foreground)] sm:col-start-3 sm:row-start-1">
        {item.description}
      </span>
    </div>
  );
}

export function ProductCard({
  group,
  items = group.items,
}: {
  readonly group: ProductGroup;
  readonly items?: readonly BlockedAtRiskItem[] | undefined;
}): JSX.Element {
  const locale = useAppLocale();
  const severity = groupSeverity(group);
  const avatar = AVATAR_CONFIG[severity];
  const mark = group.items.find((item) => item.unbackedMark)?.unbackedMark;
  return (
    <div className="overflow-hidden rounded-[var(--radius)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-inset)]">
      <div className="flex items-center gap-3 px-4 py-3">
        <div
          className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-xs font-semibold"
          style={{ background: avatar.bg, color: avatar.fg }}
          aria-hidden="true"
        >
          {initialsFromName(group.product)}
        </div>
        <div className="flex min-w-0 flex-col gap-0.5">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
            <h3 className="min-w-0 break-words text-base font-semibold tracking-[-0.015em] text-[var(--color-foreground)]">
              {group.product}
            </h3>
            <Badge
              tone="plain"
              className="flex-shrink-0 gap-1.5 whitespace-nowrap"
              style={{
                background: SEVERITY_BADGE[severity].bg,
                color: SEVERITY_BADGE[severity].fg,
              }}
              data-testid="product-header-status"
            >
              <StatusGlyph status={severity} className="size-3.5" />
              {statusLabel(severity, "screen", locale)}
            </Badge>
          </div>
          <span className="break-words text-compact text-[var(--color-muted-foreground)]">
            {assigneeLine(group)}
          </span>
          <UnbackedMarkNote mark={mark} />
        </div>
      </div>
      <div className="space-y-1 border-t border-[var(--color-border-subtle)] px-4 py-3">
        {keyIssues(items).map(({ item, key }) => (
          <IssueRow key={key} item={item} />
        ))}
      </div>
    </div>
  );
}
