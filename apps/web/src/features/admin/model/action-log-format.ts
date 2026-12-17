import type { AdminActionLogEvent } from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";
import { createTranslatorFor } from "../../../i18n/translate";

// Renders in the viewer's local timezone while honoring the active UI locale;
// unparseable values render as a hyphen sentinel in the log table.
export function formatTimestamp(value: string, locale: AppLocale = "en"): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "ru-RU", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

const SHORT_ID_TAIL = 8;
const SHORT_ID_MAX = 16;

/** Keeps the distinctive tail of a long id; the full value belongs in a title or copy action. */
export function shortId(value: string): string {
  return value.length <= SHORT_ID_MAX ? value : `…${value.slice(-SHORT_ID_TAIL)}`;
}

const graphemeSegmenter = new Intl.Segmenter(undefined, {
  granularity: "grapheme",
});

// `max` stays a UTF-16 code-unit budget for display width; whole graphemes are
// accumulated until the next one would cross `max - 1`, so an emoji or a
// combining sequence is never halved into a lone surrogate.
export function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  const graphemes = [...graphemeSegmenter.segment(value)];
  const firstOver = graphemes.find(({ segment, index }) => index + segment.length > max - 1);
  return `${value.slice(0, firstOver?.index ?? 0).trimEnd()}…`;
}

function humanizeProcedureSegment(segment: string): string {
  return segment
    .replaceAll(/([A-Z])/g, " $1")
    .replace(/^./, (character) => character.toUpperCase())
    .trim()
    .replaceAll(/\bAi\b/g, "AI")
    .replaceAll(/\bId\b/g, "ID");
}

// Friendlier "Namespace · Context: Action" label with every segment retained.
export function humanizeProcedure(procedure: string): string {
  const segments = procedure.split(".");
  if (segments.length < 2 || segments.some((segment) => segment.length === 0)) {
    return procedure;
  }
  const action = segments.at(-1);
  if (action === undefined) return procedure;
  const context = segments.slice(0, -1).map(humanizeProcedureSegment);
  return `${context.join(" · ")}: ${humanizeProcedureSegment(action)}`;
}

export function statusLabel(
  value: AdminActionLogEvent["status"],
  locale: AppLocale = "en",
): string {
  const t = createTranslatorFor(locale, "adminOps");
  return value === "success" ? t("actionLog.statusSuccess") : t("actionLog.statusFail");
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    const clipboard =
      typeof navigator === "undefined"
        ? undefined
        : (navigator as Navigator & { clipboard?: Clipboard }).clipboard;
    if (clipboard) {
      await clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fallthrough */
  }
  return false;
}
