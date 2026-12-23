"use client";

import { useQuery } from "@tanstack/react-query";
import { type JSX, type ReactElement, type RefObject, useMemo, useState } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../i18n/provider";
import { useQueryErrorHandler } from "../../../shared/hooks/query/use-query-error-handler";
import { useTRPC } from "../../../shared/lib/trpc/trpc-context";
import { PageState } from "../../../shared/ui/feedback/page-state/page-state";
import { RecordOmissionNotice } from "../../../shared/ui/feedback/record-omission-notice";
import { StaleDataNotice } from "../../../shared/ui/feedback/stale-data/stale-data-notice";
import { staleReads } from "../../../shared/ui/feedback/stale-data/stale-reads";
import { buildActivitySlideModel } from "../model/activity-slide-model";
import { buildProductScopedSlides } from "../model/product-scoped-slides";
import type { SectionSlideModel } from "../model/section-slide-contracts";
import { buildSectionSlideModel } from "../model/section-slide-model/section-slide-model";
import {
  slideArticleKey,
  sortSlidesForReview,
} from "../model/section-slide-model/section-slide-pagination";
import { slidesForDensity } from "../model/section-slide-model/slide-density-pagination";
import { SlideEmptyState } from "./slide-article-grid/slide-empty-state";
import { SlideSkeleton } from "./slide-layout/slide-skeleton";
import { StatusSlideDeck } from "./slide-layout/status-slide-deck";

interface HeadSlidesClientBaseProps {
  // When set, load the requested report period instead of the active period.
  readonly reportId?: string;
  // "product" aggregates every lead's content per product (head ScopeToggle).
  readonly scope?: "lead" | "product";
  // Viewer shell passes false so the empty-report fallback never hits a head-only procedure.
  readonly enableActivity?: boolean;
  // Head shell hosts fullscreen controls in its context toolbar.
  readonly deckRef?: RefObject<HTMLDivElement | null>;
  readonly fullscreenToggleRef?: RefObject<HTMLButtonElement | null>;
  readonly isFullscreen?: boolean;
  readonly onToggle?: () => void;
}
type HeadSlidesClientProps = HeadSlidesClientBaseProps;
interface SlideDeckArgs {
  readonly reportId: string | undefined;
  readonly scope: "lead" | "product";
  readonly enableActivity: boolean;
}
function useHeadSlideDeck({ reportId, scope, enableActivity }: SlideDeckArgs) {
  const locale = useAppLocale();
  const trpc = useTRPC();

  const weeklyQ = useQuery(trpc.weeklyReport.get.queryOptions(reportId ? { reportId } : {}));
  const needsActivityFallback =
    enableActivity &&
    weeklyQ.data !== undefined &&
    weeklyQ.data.status !== "no-period" &&
    !weeklyQ.data.archived &&
    weeklyQ.data.periodStatus !== "published" &&
    weeklyQ.data.leadSections.length === 0;
  const activityQ = useQuery({
    ...trpc.activity.live.queryOptions(),
    enabled: needsActivityFallback,
  });
  useQueryErrorHandler(weeklyQ, {
    event: "headSlides.weeklyReport.load_failed",
    component: "HeadSlidesClient",
    procedure: "weeklyReport.get",
  });

  useQueryErrorHandler(
    {
      isError: needsActivityFallback && activityQ.isError,
      isSuccess: activityQ.isSuccess,
      error: activityQ.error,
    },
    {
      event: "headSlides.activity.load_failed",
      component: "HeadSlidesClient",
      procedure: "activity.live",
    },
  );
  // Live activity is keyed without a period, so cached rows of another report
  // can sit in the cache while the selected period's activity refetches.
  const activityMismatch =
    needsActivityFallback &&
    activityQ.data !== undefined &&
    weeklyQ.data.status === "active" &&
    activityQ.data.reportId !== weeklyQ.data.reportId;

  const documentSlides = useMemo(() => {
    if (!weeklyQ.data || weeklyQ.data.status === "no-period") return [];
    if (weeklyQ.data.leadSections.length > 0) {
      const base =
        scope === "product"
          ? buildProductScopedSlides(weeklyQ.data.leadSections, locale)
          : weeklyQ.data.leadSections.map((section) => buildSectionSlideModel(section, { locale }));
      return sortSlidesForReview(base);
    }
    if (!needsActivityFallback || activityQ.data?.reportId !== weeklyQ.data.reportId) return [];
    return sortSlidesForReview(
      activityQ.data.rows.map((row) => buildActivitySlideModel(row, locale)),
    );
  }, [weeklyQ.data, activityQ.data, scope, needsActivityFallback, locale]);
  const slides = useMemo(
    () => slidesForDensity(documentSlides, "document", locale),
    [documentSlides, locale],
  );
  // The activity read counts only while its rows are the ones on screen.
  const stale = staleReads(
    needsActivityFallback && !activityMismatch ? [weeklyQ, activityQ] : [weeklyQ],
  );
  return {
    weeklyQ,
    activityQ,
    needsActivityFallback,
    activityMismatch,
    slides,
    stale,
  };
}

interface SlideDeckState {
  readonly isWeeklyLoading: boolean;
  readonly isWeeklyError: boolean;
  readonly isWeeklyRetrying: boolean;
  readonly onWeeklyRetry: () => void;
  readonly hasPeriod: boolean;
  readonly needsActivityFallback: boolean;
  readonly isActivityLoading: boolean;
  readonly isActivityError: boolean;
  readonly isActivityRetrying: boolean;
  readonly onActivityRetry: () => void;
  readonly staleNotice: ReactElement | null;
}

// The non-deck states, in the order they must win: the weekly report gates
// everything, and the activity fallback only gates when it is the source.
function slideDeckFallback(
  state: SlideDeckState,
  toolbar: Parameters<typeof SlideSkeleton>[0]["toolbar"],
  t: AppTranslator<"siteSlides">,
): ReactElement | null {
  if (state.isWeeklyLoading) return <SlideSkeleton mode="head" toolbar={toolbar} />;

  if (state.isWeeklyError) {
    return (
      <PageState
        title={t("empty.loadErrorTitle")}
        titleAs="h2"
        description={t("empty.headLoadErrorMessage")}
        retry={{
          label: state.isWeeklyRetrying ? t("empty.retrying") : t("empty.retry"),
          retrying: state.isWeeklyRetrying,
          onRetry: state.onWeeklyRetry,
        }}
      />
    );
  }

  if (!state.hasPeriod) {
    // "No active period" is loaded content too: it stays under the notice.
    return (
      <>
        {state.staleNotice}
        <SlideEmptyState
          title={t("empty.noActiveDeckTitle")}
          message={t("empty.noActiveDeckMessage")}
        />
      </>
    );
  }

  if (!state.needsActivityFallback) return null;

  if (state.isActivityLoading) return <SlideSkeleton mode="head" toolbar={toolbar} />;

  if (state.isActivityError) {
    return (
      <PageState
        title={t("empty.loadErrorTitle")}
        titleAs="h2"
        description={t("empty.headLoadErrorMessage")}
        retry={{
          label: state.isActivityRetrying ? t("empty.retrying") : t("empty.retry"),
          retrying: state.isActivityRetrying,
          onRetry: state.onActivityRetry,
        }}
      />
    );
  }

  return null;
}

// The selected slide is remembered by key, so a refetch that reorders, adds or
// removes other slides keeps it; an absent key renders the first slide.
function selectedSlideIndex(
  slides: readonly SectionSlideModel[],
  selectedKey: string | null,
): number {
  const index = slides.findIndex((slide) => slideArticleKey(slide) === selectedKey);
  return index === -1 ? 0 : index;
}

export function HeadSlidesClient({
  reportId,
  scope = "lead",
  enableActivity = true,
  deckRef,
  fullscreenToggleRef,
  isFullscreen,
  onToggle,
}: HeadSlidesClientProps = {}): JSX.Element {
  const t = useTranslations("siteSlides");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const { weeklyQ, activityQ, needsActivityFallback, activityMismatch, slides, stale } =
    useHeadSlideDeck({
      reportId,
      scope,
      enableActivity,
    });

  const selectedIndex = selectedSlideIndex(slides, selectedKey);

  const staleNotice = stale ? (
    <StaleDataNotice updatedAt={stale.updatedAt} retrying={stale.retrying} onRetry={stale.retry} />
  ) : null;

  const fallback = slideDeckFallback(
    {
      isWeeklyLoading: weeklyQ.isLoading,
      isWeeklyError: weeklyQ.isError && weeklyQ.data === undefined,
      isWeeklyRetrying: weeklyQ.isFetching,
      onWeeklyRetry: () => {
        void weeklyQ.refetch();
      },
      hasPeriod: !!weeklyQ.data && weeklyQ.data.status !== "no-period",
      needsActivityFallback,
      isActivityLoading: activityQ.isLoading || (activityMismatch && activityQ.isFetching),
      // Cached rows of another report are not data for this one.
      isActivityError: activityQ.isError && (activityQ.data === undefined || activityMismatch),
      isActivityRetrying: activityQ.isFetching,
      onActivityRetry: () => {
        void activityQ.refetch();
      },
      staleNotice,
    },
    isFullscreen !== undefined && onToggle !== undefined ? "none" : "fullscreen",
    t,
  );
  if (fallback) return fallback;

  // Slides show finished records only; the reader is told what that leaves out.
  const recordOmissions = weeklyQ.data?.status === "active" ? weeklyQ.data.recordOmissions : null;

  return (
    <>
      {staleNotice}
      {recordOmissions === null ? null : <RecordOmissionNotice summary={recordOmissions} />}
      <StatusSlideDeck
        slides={slides}
        selectedIndex={selectedIndex}
        onSelect={(index) => {
          const slide = slides[index];
          setSelectedKey(slide === undefined ? null : slideArticleKey(slide));
        }}
        mode="head"
        deckRef={deckRef}
        fullscreenToggleRef={fullscreenToggleRef}
        isFullscreen={isFullscreen}
        onToggle={onToggle}
      />
    </>
  );
}
