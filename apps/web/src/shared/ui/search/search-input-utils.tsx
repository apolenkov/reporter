import type { SearchHit } from "@weeklyreport/shared";
import { useEffect, useState } from "react";

import type { AppLocale } from "../../../i18n/config";
import { createTranslatorFor } from "../../../i18n/translate";
import { ADMIN_ROUTE } from "../navigation/nav-links/nav-links";

export type SearchScope = "mine" | "all" | "published";

export const DEBOUNCE_MS = 300;
export const MIN_LEN = 2;
export const MAX_LEN = 200;

// Only the `all` scope reaches product hits; lead and viewer sessions exclude
// them. The accessible name follows that reach instead of a fixed string.
export function searchScopeLabel(scope: SearchScope, locale: AppLocale = "en"): string {
  const t = createTranslatorFor(locale, "site");
  return scope === "all" ? t("search.scopeAll") : t("search.scopeReports");
}

// One option-id contract: the input's active descendant and the popup's reveal
// effect must address the same result node.
export function searchOptionId(resultsId: string, index: number): string {
  return `${resultsId}-option-${index}`;
}

export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(value);
    }, delayMs);
    return () => {
      clearTimeout(timer);
    };
  }, [value, delayMs]);
  return debounced;
}

// No `#section-<id>` fragment: lead form has no matching id target (dead scroll).
// An unavailable hit has no real destination — never a "#" placeholder that
// would jump the page as if it were a link.
export type SearchTarget =
  { readonly kind: "navigable"; readonly url: string } | { readonly kind: "unavailable" };

function productTarget(productId: string, isViewer: boolean): SearchTarget {
  // Viewer has no product surface; project hits are excluded server- and
  // client-side, so a stray hit is an unavailable result, not a page jump.
  if (isViewer) return { kind: "unavailable" };
  return {
    kind: "navigable",
    url: `${ADMIN_ROUTE}?tab=products&filter=${productId}`,
  };
}

// Viewer item/risk/decision hits go to the read-only published report,
// not the lead form.
function reportTarget(reportId: string, isViewer: boolean): SearchTarget {
  return {
    kind: "navigable",
    url: isViewer ? `/reports/${reportId}` : `/reporter/report/${reportId}`,
  };
}

export function targetUrlFor(hit: SearchHit, isViewer: boolean): SearchTarget {
  if (hit.type === "project") return productTarget(hit.id, isViewer);
  if (hit.reportId) return reportTarget(hit.reportId, isViewer);
  return { kind: "unavailable" };
}

export function searchTypeBadge(
  type: SearchHit["type"],
  locale: AppLocale = "en",
): { readonly label: string; readonly aria: string } {
  const t = createTranslatorFor(locale, "site");
  switch (type) {
    case "item":
      return { label: t("search.badges.item"), aria: t("search.badges.itemAria") };
    case "risk":
      return { label: t("search.badges.risk"), aria: t("search.badges.riskAria") };
    case "decision":
      return { label: t("search.badges.decision"), aria: t("search.badges.decisionAria") };
    case "project":
      return { label: t("search.badges.project"), aria: t("search.badges.projectAria") };
  }
}

// Marker width used when unwrapping server-highlighted snippets.
const SNIPPET_MARKER_LENGTH = 2;

// Stable keys per chunk so React can reconcile highlight marks across re-renders.
// The server wraps each match in literal `<<…>>` markers; split + indexOf bounds
// the scan to one linear pass with no regex backtracking.
export function renderSnippet(snippet: string): React.ReactNode {
  if (!snippet) return null;
  const parts = splitSnippetMarkers(snippet);
  return parts.map((part, idx) => {
    if (part.startsWith("<<") && part.endsWith(">>")) {
      const inner = part.slice(SNIPPET_MARKER_LENGTH, -SNIPPET_MARKER_LENGTH);
      return (
        <mark
          key={`m-${idx.toString()}`}
          className="rounded-[0.125rem] bg-[var(--color-success)] px-0.5 text-[var(--color-foreground)]"
        >
          {inner}
        </mark>
      );
    }
    return <span key={`t-${idx.toString()}`}>{part}</span>;
  });
}

function splitSnippetMarkers(snippet: string): readonly string[] {
  const [head = "", ...chunks] = snippet.split("<<");
  return [
    head,
    ...chunks.flatMap((chunk) => {
      const close = chunk.indexOf(">>");
      if (close === -1) return [`<<${chunk}`];
      return [
        `<<${chunk.slice(0, close + SNIPPET_MARKER_LENGTH)}`,
        chunk.slice(close + SNIPPET_MARKER_LENGTH),
      ];
    }),
  ];
}
