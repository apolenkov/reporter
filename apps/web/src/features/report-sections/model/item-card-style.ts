import type { CSSProperties } from "react";

import { createTranslatorFor } from "../../../i18n/translate";

export interface StatusBadge {
  bg: string;
  text: string;
  label: string;
}

type CommonKey = Parameters<ReturnType<typeof createTranslatorFor<"common">>>[0];
const commonEn = (key: CommonKey): string => createTranslatorFor("en", "common")(key);

// The quiet not-in-flight states (planned / paused / postponed) share one
// muted pill treatment — only their label differs.
const MUTED_BADGE_BG = "var(--color-muted)";
const MUTED_BADGE_TEXT = "var(--color-muted-foreground)";

export const STATUS_BADGE = {
  "in-progress": {
    bg: "var(--color-success)",
    text: "var(--color-primary)",
    get label() {
      return commonEn("progress.inProgress");
    },
  },
  completed: {
    bg: "var(--color-primary)",
    text: "var(--color-primary-foreground)",
    get label() {
      return commonEn("progress.done");
    },
  },
  blocked: {
    bg: "var(--color-status-blocked-bg)",
    text: "var(--color-destructive)",
    get label() {
      return commonEn("statuses.blocked");
    },
  },
  // A DERIVED-only amber alarm (there is no stored at-risk item status) —
  // token-derived, not hardcoded hex.
  "at-risk": {
    bg: "var(--color-status-at-risk-bg)",
    text: "var(--color-status-at-risk-fg)",
    get label() {
      return commonEn("statuses.atRisk");
    },
  },
  planned: {
    bg: MUTED_BADGE_BG,
    text: MUTED_BADGE_TEXT,
    get label() {
      return commonEn("progress.planned");
    },
  },
  paused: {
    bg: MUTED_BADGE_BG,
    text: MUTED_BADGE_TEXT,
    get label() {
      return commonEn("progress.paused");
    },
  },
  postponed: {
    bg: MUTED_BADGE_BG,
    text: MUTED_BADGE_TEXT,
    get label() {
      return commonEn("progress.postponed");
    },
  },
} as const satisfies Record<string, StatusBadge>;

// Uniform static-render height, sized to fit the chrome rows plus three clamped
// body lines. Rules: openspec/specs/lead-item-card-uniformity/spec.md.
// In rem, so the card and the empty-column placeholder grow with the reader's text.
export const ITEM_CARD_REFERENCE_HEIGHT = "9.375rem";

/** The 3px accent stripe under the card, red only when the item is blocked. */
const accentColor = (isBlocked: boolean): string =>
  isBlocked ? "var(--color-destructive)" : "var(--color-brand-accent)";

export function cardContainerStyle(opts: {
  isPlanned: boolean;
  isBlocked: boolean;
}): CSSProperties {
  const { isPlanned, isBlocked } = opts;
  const borderStyle = isPlanned ? "dashed" : "solid";
  // Faint blocked border uses the destructive token at 20%.
  const borderColor = isBlocked
    ? "color-mix(in srgb, var(--color-destructive) 20%, transparent)"
    : "var(--color-muted)";
  return {
    height: ITEM_CARD_REFERENCE_HEIGHT,
    borderTop: `1px ${borderStyle} ${borderColor}`,
    borderRight: `1px ${borderStyle} ${borderColor}`,
    borderBottom: `1px ${borderStyle} ${borderColor}`,
    borderLeft: isPlanned
      ? "3px dashed var(--color-brand-accent)"
      : `3px solid ${accentColor(isBlocked)}`,
    background: isBlocked ? "var(--color-status-blocked-bg)" : "var(--color-background)",
  };
}
