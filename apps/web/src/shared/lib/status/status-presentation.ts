import type { CanonicalStatus } from "@weeklyreport/shared";
import { CircleCheck, type LucideIcon, Minus, OctagonX, TriangleAlert } from "lucide-react";

import type { AppLocale } from "../../../i18n/config";
import { createTranslatorFor } from "../../../i18n/translate";

// Centralize status presentation while leaving token values and the vocabulary
// owned by shared status semantics.
export type StatusLabelVariant = "screen" | "print" | "worstPill";
export type StatusIconVariant = "default" | "product";

interface StatusPresentation {
  readonly icons: Record<StatusIconVariant, LucideIcon | null>;
  readonly dotClassName: string;
  readonly iconClassName: string;
  readonly toneClassName: string;
}

const STATUS_PRESENTATION: Record<CanonicalStatus, StatusPresentation> = {
  blocked: {
    icons: { default: OctagonX, product: OctagonX },
    dotClassName: "bg-[var(--color-destructive)]",
    iconClassName: "text-[var(--color-destructive)]",
    // Blocked pills pair the stronger surface with destructive text so their
    // status remains legible at presentation scale.
    toneClassName:
      "bg-[var(--color-status-blocked-bg)] text-[var(--color-destructive)] border-[var(--color-chip-blocked-border)]",
  },
  "at-risk": {
    icons: { default: TriangleAlert, product: TriangleAlert },
    dotClassName: "bg-[var(--color-status-dot-at-risk)]",
    iconClassName: "text-[var(--color-chip-at-risk-text)]",
    toneClassName:
      "bg-[var(--color-chip-at-risk-bg)] text-[var(--color-chip-at-risk-text)] border-[var(--color-chip-at-risk-border)]",
  },
  "on-track": {
    icons: { default: null, product: CircleCheck },
    dotClassName: "bg-[var(--color-primary)]",
    iconClassName: "text-[var(--color-primary)]",
    toneClassName:
      "bg-[var(--color-chip-on-track-bg)] text-[var(--color-chip-on-track-text)] border-[var(--color-chip-on-track-border)]",
  },
  empty: {
    icons: { default: null, product: Minus },
    dotClassName: "bg-[var(--color-muted-foreground)] opacity-50",
    iconClassName: "text-[var(--color-muted-foreground)]",
    toneClassName:
      "bg-[var(--color-surface-muted)] text-[var(--color-muted-foreground)] border-[var(--color-border)]",
  },
};

type StatusLabelKey =
  | "statusLabels.blocked.screen"
  | "statusLabels.blocked.print"
  | "statusLabels.blocked.worstPill"
  | "statusLabels.at-risk.screen"
  | "statusLabels.at-risk.print"
  | "statusLabels.at-risk.worstPill"
  | "statusLabels.on-track.screen"
  | "statusLabels.on-track.print"
  | "statusLabels.on-track.worstPill"
  | "statusLabels.empty.screen"
  | "statusLabels.empty.print"
  | "statusLabels.empty.worstPill";

const LABEL_KEY: Record<CanonicalStatus, Record<StatusLabelVariant, StatusLabelKey>> = {
  blocked: {
    screen: "statusLabels.blocked.screen",
    print: "statusLabels.blocked.print",
    worstPill: "statusLabels.blocked.worstPill",
  },
  "at-risk": {
    screen: "statusLabels.at-risk.screen",
    print: "statusLabels.at-risk.print",
    worstPill: "statusLabels.at-risk.worstPill",
  },
  "on-track": {
    screen: "statusLabels.on-track.screen",
    print: "statusLabels.on-track.print",
    worstPill: "statusLabels.on-track.worstPill",
  },
  empty: {
    screen: "statusLabels.empty.screen",
    print: "statusLabels.empty.print",
    worstPill: "statusLabels.empty.worstPill",
  },
};

// Default English keeps existing callers/tests on the English dictionary until
// stage 2 supplies the active locale everywhere.
export function statusLabel(
  status: CanonicalStatus,
  variant: StatusLabelVariant,
  locale: AppLocale = "en",
): string {
  return createTranslatorFor(locale, "common")(LABEL_KEY[status][variant]);
}

export function statusDotClassName(status: CanonicalStatus): string {
  return STATUS_PRESENTATION[status].dotClassName;
}

export function statusIconClassName(status: CanonicalStatus): string {
  return STATUS_PRESENTATION[status].iconClassName;
}

export function statusToneClassName(status: CanonicalStatus): string {
  return STATUS_PRESENTATION[status].toneClassName;
}

export function statusIcon(status: CanonicalStatus, variant: "product"): LucideIcon;

export function statusIcon(status: CanonicalStatus): LucideIcon | null;

export function statusIcon(
  status: CanonicalStatus,
  variant: StatusIconVariant = "default",
): LucideIcon | null {
  return STATUS_PRESENTATION[status].icons[variant];
}
