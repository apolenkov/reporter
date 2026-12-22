import { PAUSED_PROGRESS } from "../../../../shared/lib/status/item-progress-presentation";
import {
  STATUS_BADGE as ITEM_STATUS_BADGE,
  type WeeklyProductStatus,
  type WeeklyReportItem,
} from "../../../report-sections";

export interface StatusConfig {
  avatarBg: string;
  avatarText: string;
}

export const CSS = {
  success: "var(--color-success)",
  muted: "var(--color-muted)",
  statusBlockedBg: "var(--color-status-blocked-bg)",
  destructive: "var(--color-destructive)",
  statusAtRiskBorder: "var(--color-status-at-risk-border)",
  statusAtRiskFg: "var(--color-status-at-risk-fg)",
  mutedForeground: "var(--color-muted-foreground)",
} as const;

// Product avatars remain neutral at risk. Item rows signal at-risk through
// their amber badge; Risk/Escalation rows use amber rails. Blocked stays red.
export const STATUS_CONFIG = {
  "on-track": {
    avatarBg: CSS.success,
    avatarText: "var(--color-primary)",
  },
  "at-risk": {
    avatarBg: CSS.muted,
    avatarText: "var(--color-foreground)",
  },
  blocked: {
    avatarBg: CSS.statusBlockedBg,
    avatarText: CSS.destructive,
  },
  empty: {
    avatarBg: CSS.muted,
    avatarText: CSS.mutedForeground,
  },
} as const satisfies Record<WeeklyProductStatus, StatusConfig>;

// Stage, content and status stack on mobile; rank and rail span those rows.
export const ROW_GRID =
  "grid grid-cols-[20px_3px_minmax(0,1fr)] items-start gap-x-2 gap-y-1 [&>:nth-child(-n+2)]:row-span-3 [&>:nth-child(n+3)]:col-start-3 sm:grid-cols-[20px_3px_minmax(0,84px)_minmax(0,1fr)_auto] sm:gap-y-0 sm:[&>:nth-child(-n+2)]:row-span-1 sm:[&>:nth-child(n+3)]:col-start-auto md:grid-cols-[20px_3px_minmax(0,124px)_minmax(0,1fr)_104px] md:gap-x-3.5";

// The product-status dot in the header reads its hue from a named token
// (red=blocked alarm, amber=at-risk, green=on-track, muted=empty).
export const HEADER_STATUS_TONE = {
  "on-track": "var(--color-chip-on-track-text)",
  "at-risk": CSS.statusAtRiskFg,
  blocked: CSS.destructive,
  empty: CSS.mutedForeground,
} as const satisfies Record<WeeklyProductStatus, string>;

// The at-risk dot keeps the amber hue of the portfolio overview; its label
// stays on the darker foreground token for contrast.
export const HEADER_STATUS_DOT = {
  ...HEADER_STATUS_TONE,
  "at-risk": "var(--color-status-dot-at-risk)",
} as const satisfies Record<WeeklyProductStatus, string>;

// Each workflow status resolves its badge through named tokens, never hardcoded
// hex: blocked=red alarm, at-risk=amber alarm, in-progress=steel-blue,
// completed=success green, planned/paused/postponed=muted.
export const STATUS_BADGE = {
  blocked: {
    get label() {
      return ITEM_STATUS_BADGE.blocked.label;
    },
    bg: CSS.statusBlockedBg,
    fg: CSS.destructive,
  },
  "at-risk": {
    get label() {
      return ITEM_STATUS_BADGE["at-risk"].label;
    },
    bg: "var(--color-status-at-risk-bg)",
    fg: CSS.statusAtRiskFg,
  },
  "in-progress": {
    get label() {
      return ITEM_STATUS_BADGE["in-progress"].label;
    },
    bg: "var(--color-status-in-progress-bg)",
    fg: "var(--color-status-in-progress-fg)",
  },
  completed: {
    get label() {
      return ITEM_STATUS_BADGE.completed.label;
    },
    bg: CSS.success,
    fg: "var(--color-success-foreground)",
  },
  planned: {
    get label() {
      return ITEM_STATUS_BADGE.planned.label;
    },
    bg: CSS.muted,
    fg: CSS.mutedForeground,
  },
  paused: {
    get label() {
      return PAUSED_PROGRESS.label;
    },
    bg: CSS.muted,
    fg: `var(${PAUSED_PROGRESS.foreground})`,
  },
  postponed: {
    get label() {
      return ITEM_STATUS_BADGE.postponed.label;
    },
    bg: CSS.muted,
    fg: CSS.mutedForeground,
  },
} as const satisfies Record<string, { label: string; bg: string; fg: string }>;

// Item row left-stripe: red only for blocked (the alarm hue); every other status
// is carried by the right-side badge, so the rail stays a neutral spine.
export function itemRailTone(status: string): string {
  if (status === "paused") return `var(${PAUSED_PROGRESS.foreground})`;
  return status === "blocked" ? CSS.destructive : "var(--color-border)";
}

export function severityRailTone(severity: "blocked" | "at-risk"): string {
  return severity === "blocked" ? CSS.destructive : CSS.statusAtRiskBorder;
}

export const SECTION_DIVIDER =
  "border-t border-[var(--color-border-subtle)] pt-5 first:border-t-0 first:pt-0";

// Lets the expand animation start before the smooth scroll kicks in.
export const SCROLL_INTO_VIEW_DELAY_MS = 80;

export type StatusBadgeStatus = WeeklyReportItem["status"];
