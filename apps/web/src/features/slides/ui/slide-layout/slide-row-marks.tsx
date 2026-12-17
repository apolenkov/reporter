import { shortNameFromName } from "@weeklyreport/shared";
import type { JSX, RefObject } from "react";
import { useRef } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { useAppLocale } from "../../../../i18n/provider";
import { createTranslatorFor } from "../../../../i18n/translate";
import { stageDisplayName } from "../../../../shared/lib/format/stage-label";
import { useSdlcTooltip } from "../../../../shared/ui/feedback/sdlc-tooltip";
import { STAGE_ICONS } from "../../../report-sections";
import type { GridAuthor, GridTone } from "../../model/slide-grid-authors/slide-grid-model";
import { authorRoleLabel } from "../author-role-label";
import { SLIDE_AUTHOR_BADGE_CLASS } from "./slide-layout";

export function useHoverTooltip<T extends HTMLElement = HTMLSpanElement>(
  content: string,
): { ref: RefObject<T | null>; onMouseEnter: () => void; onMouseLeave: () => void } {
  const ref = useRef<T | null>(null);
  const tooltip = useSdlcTooltip();
  return {
    ref,
    onMouseEnter: () => {
      const el = ref.current;
      if (el) tooltip.show(el.getBoundingClientRect(), content);
    },
    onMouseLeave: () => {
      tooltip.hide();
    },
  };
}

// Cycled CSS tokens; owner is always slot 0.
export function authorSlotBackground(author: GridAuthor): string {
  return `var(--slide-author-${String(author.colorIndex)})`;
}

function authorBadgeLabel(author: GridAuthor | undefined, locale: AppLocale): string {
  if (author === undefined) {
    return createTranslatorFor(locale, "siteSlides")("header.unknownAuthor");
  }
  const shortName = shortNameFromName(author.name);
  if (author.role === undefined) return shortName;
  return `${shortName} · ${authorRoleLabel(author.role, locale)}`;
}

export function AuthorBadge({ author }: { readonly author: GridAuthor | undefined }): JSX.Element {
  const locale = useAppLocale();
  // The tooltip label mirrors the footer legend entry for pointer users
  // inspecting the persistent row marker.
  const unknown = author === undefined;
  const label = authorBadgeLabel(author, locale);
  const tooltip = useHoverTooltip(label);
  // A missing author still surfaces the foreign-record marker as unknown.
  return (
    <span
      {...tooltip}
      data-testid="slide-author-badge"
      className={SLIDE_AUTHOR_BADGE_CLASS}
      style={
        unknown
          ? { background: "var(--color-muted)" }
          : { background: authorSlotBackground(author) }
      }
    >
      <span aria-hidden="true">{unknown ? "?" : author.initials}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

// Frame is the status: dashed = in flight; tint-only = done/at-risk/blocked.
// Postponed also mutes text (deprioritized, not alarmed).
export const TONE_BORDER: Record<GridTone, string> = {
  neutral: "border-dashed border-[var(--color-border-strong)]",
  note: "border-[var(--card-surface-border)]",
  completed: "border-transparent bg-[var(--color-chip-on-track-bg)]",
  "at-risk": "border-transparent bg-[var(--color-status-at-risk-bg)]",
  blocked: "border-transparent bg-[var(--color-chip-blocked-bg)]",
  paused: "border-dashed border-[var(--color-border-strong)]",
  postponed:
    "border-dashed border-[var(--color-border-strong)] text-[var(--color-muted-foreground)]",
};

// The hidden label gives screen readers the status conveyed by the frame tint.
export function toneSrLabel(tone: GridTone, locale: AppLocale = "en"): string | null {
  const tCommon = createTranslatorFor(locale, "common");
  const tSlides = createTranslatorFor(locale, "siteSlides");
  switch (tone) {
    case "neutral":
    case "note":
      return null;
    case "completed":
      return tSlides("rows.toneCompleted");
    case "at-risk":
      return tCommon("statuses.atRisk");
    case "blocked":
      return tCommon("statuses.blocked");
    case "paused":
      return tCommon("progress.paused");
    case "postponed":
      return tCommon("progress.postponed");
  }
}

// A stage can repeat (e.g. Testing twice), so the key adds the occurrence index.
function keyedStages(
  stageNames: readonly string[],
): readonly { readonly key: string; readonly stageName: string }[] {
  const seen = new Map<string, number>();
  return stageNames.map((stageName) => {
    const occurrence = seen.get(stageName) ?? 0;
    seen.set(stageName, occurrence + 1);
    return { key: `${stageName}:${String(occurrence)}`, stageName };
  });
}

function StageWatermark({ stageName }: { readonly stageName: string }) {
  const locale = useAppLocale();
  const tooltip = useHoverTooltip(stageDisplayName(stageName, locale));
  const Icon = STAGE_ICONS[stageName];
  if (!Icon) return null;
  return (
    <span {...tooltip} className="inline-flex shrink-0">
      <Icon className="h-4 w-4" />
    </span>
  );
}

export function StageWatermarks({
  stageNames,
}: {
  readonly stageNames: readonly string[];
}): JSX.Element | null {
  if (stageNames.length === 0) return null;
  return (
    <span
      aria-hidden="true"
      data-testid="slide-stage-watermarks"
      className="inline-flex min-w-0 max-w-full flex-wrap items-center justify-end gap-0.5 opacity-[0.28]"
    >
      {keyedStages(stageNames).map(({ key, stageName }) => (
        <StageWatermark key={key} stageName={stageName} />
      ))}
    </span>
  );
}

// Only stages that appear on the slide, in canonical pipeline order.
export function StageLegend({
  stageNames,
}: {
  readonly stageNames: readonly string[];
}): JSX.Element | null {
  const locale = useAppLocale();
  if (stageNames.length === 0) return null;
  return (
    <div
      data-testid="slide-stage-legend"
      className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--color-muted-foreground)]"
    >
      {keyedStages(stageNames).map(({ key, stageName }) => {
        const Icon = STAGE_ICONS[stageName];
        if (!Icon) return null;
        return (
          <span key={key} className="inline-flex items-center gap-1">
            <Icon aria-hidden="true" className="h-4 w-4" />
            {stageDisplayName(stageName, locale)}
          </span>
        );
      })}
    </div>
  );
}
