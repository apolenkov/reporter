import { shortNameFromName } from "@weeklyreport/shared";
import {
  CalendarClock,
  CircleCheck,
  CirclePause,
  CirclePlay,
  CircleSlash,
  FileText,
  type LucideIcon,
  OctagonX,
  TriangleAlert,
} from "lucide-react";
import type { JSX } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { createTranslatorFor } from "../../../../i18n/translate";
import { stageDisplayName } from "../../../../shared/lib/format/stage-label";
import { stageColorVar } from "../../../../shared/lib/format/stage-presentation";
import { HintTooltip } from "../../../../shared/ui/report-shell/reason-tooltip";
import { STAGE_ICONS } from "../../../report-sections";
import type { GridAuthor, GridTone } from "../../model/slide-grid-authors/slide-grid-model";
import { authorRoleLabel } from "../author-role-label";
import { SLIDE_AUTHOR_BADGE_CLASS } from "../slide-layout/slide-layout";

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
  // A missing author still surfaces the foreign-record marker as unknown.
  return (
    <HintTooltip content={label}>
      <span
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
    </HintTooltip>
  );
}

// Frame and glyph carry the status: dashed = in flight; dotted + tint = paused;
// muted dashed = planned; tint-only = done/at-risk/blocked. Postponed also mutes text.
export const TONE_BORDER: Record<GridTone, string> = {
  neutral: "border-dashed border-[var(--color-border-strong)]",
  planned: "border-dashed border-[var(--color-border)] bg-[var(--color-surface-muted)]",
  note: "border-[var(--card-surface-border)]",
  completed: "border-transparent bg-[var(--color-chip-on-track-bg)]",
  "at-risk": "border-transparent bg-[var(--color-status-at-risk-bg)]",
  blocked: "border-transparent bg-[var(--color-chip-blocked-bg)]",
  paused:
    "border-dotted border-[var(--color-status-in-progress-fg)] bg-[var(--color-status-in-progress-bg)]",
  postponed:
    "border-dashed border-[var(--color-border-strong)] text-[var(--color-muted-foreground)]",
};

interface RowStatusPresentation {
  readonly Icon: LucideIcon;
  readonly iconClassName: string;
}

// Shapes match the product-header status glyphs for done / at-risk / blocked;
// paused has its own glyph so it cannot be confused with in-progress, and
// planned uses a calendar glyph so it is not drawn as in-progress.
const ROW_STATUS_PRESENTATION: Record<GridTone, RowStatusPresentation> = {
  neutral: {
    Icon: CirclePlay,
    iconClassName: "text-[var(--color-status-in-progress-fg)]",
  },
  planned: {
    Icon: CalendarClock,
    iconClassName: "text-[var(--color-muted-foreground)]",
  },
  note: { Icon: FileText, iconClassName: "text-[var(--color-decisions-accent)]" },
  completed: {
    Icon: CircleCheck,
    iconClassName: "text-[var(--color-chip-on-track-text)]",
  },
  "at-risk": {
    Icon: TriangleAlert,
    iconClassName: "text-[var(--color-status-at-risk-fg)]",
  },
  blocked: { Icon: OctagonX, iconClassName: "text-[var(--color-destructive)]" },
  paused: {
    Icon: CirclePause,
    iconClassName: "text-[var(--color-status-in-progress-fg)]",
  },
  postponed: {
    Icon: CircleSlash,
    iconClassName: "text-[var(--color-muted-foreground)]",
  },
};

function toneLabel(tone: GridTone, locale: AppLocale = "en"): string {
  const tCommon = createTranslatorFor(locale, "common");
  const tSlides = createTranslatorFor(locale, "siteSlides");
  switch (tone) {
    case "neutral":
      return tCommon("progress.inProgress");
    case "planned":
      return tCommon("progress.planned");
    case "note":
      return tSlides("rows.toneDecision");
    case "completed":
      return tCommon("progress.done");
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

// The hidden label gives screen readers the status conveyed by frame and glyph.
export function toneSrLabel(tone: GridTone, locale: AppLocale = "en"): string {
  return toneLabel(tone, locale);
}

// Visible glyph: decorative to assistive technology because the row already
// carries the same status as hidden text.
export function RowStatusGlyph({ tone }: { readonly tone: GridTone }): JSX.Element {
  const { Icon, iconClassName } = ROW_STATUS_PRESENTATION[tone];
  return (
    <span
      aria-hidden="true"
      data-testid={`slide-row-status-${tone}`}
      className={`inline-flex h-4 w-4 shrink-0 items-center justify-center ${iconClassName}`}
    >
      <Icon className="h-3.5 w-3.5" />
    </span>
  );
}

// Footer line: every status tone present on the slide, in a fixed order.
export function SlideStatusLegend({
  tones,
}: {
  readonly tones: readonly GridTone[];
}): JSX.Element | null {
  const locale = useAppLocale();
  if (tones.length === 0) return null;
  return (
    <div
      data-testid="slide-status-legend"
      className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--color-muted-foreground)]"
    >
      {tones.map((tone) => (
        <span key={tone} className="inline-flex items-center gap-1">
          <RowStatusGlyph tone={tone} />
          {toneLabel(tone, locale)}
        </span>
      ))}
    </div>
  );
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
  const t = useTranslations("siteSlides");
  const displayName = stageDisplayName(stageName, locale);
  const Icon = STAGE_ICONS[stageName];
  if (!Icon) return null;
  return (
    <HintTooltip content={displayName}>
      <span className="inline-flex shrink-0 items-center">
        <Icon aria-hidden="true" className="h-4 w-4" style={{ color: stageColorVar(stageName) }} />
        <span className="sr-only">{t("rows.stageAria", { stage: displayName })}</span>
      </span>
    </HintTooltip>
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
      data-testid="slide-stage-watermarks"
      className="inline-flex min-w-0 max-w-full flex-wrap items-center justify-end gap-0.5"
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
            <Icon
              aria-hidden="true"
              className="h-4 w-4"
              style={{ color: stageColorVar(stageName) }}
            />
            {stageDisplayName(stageName, locale)}
          </span>
        );
      })}
    </div>
  );
}
