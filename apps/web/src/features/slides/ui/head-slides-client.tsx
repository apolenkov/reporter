"use client";

import { useQuery } from "@tanstack/react-query";
import type { ActivityLiveResponse, WeeklyReportGetResponse } from "@weeklyreport/shared";
import {
  type JSX,
  type ReactElement,
  type RefObject,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";

import type { AppLocale } from "../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../i18n/provider";
import { useQueryErrorHandler } from "../../../shared/hooks/query/use-query-error-handler";
import { useReportRefresh } from "../../../shared/lib/query/use-report-refresh";
import { useTRPC } from "../../../shared/lib/trpc/trpc-context";
import { RecordOmissionNotice } from "../../../shared/ui/feedback/record-omission-notice";
import { StaleDataNotice } from "../../../shared/ui/feedback/stale-data/stale-data-notice";
import { staleReads } from "../../../shared/ui/feedback/stale-data/stale-reads";
import type { SlideAddress } from "../../../shared/ui/report-shell/segmented-toggle/use-report-shell-url-state";
import { buildActivitySlideModel } from "../model/activity-slide-model";
import {
  layoutMeetingSlides,
  type MeetingSlide,
} from "../model/product-scope/meeting-slide-layout";
import { meetingProducts } from "../model/product-scope/meeting-slide-products";
import { buildProductScopedSlides } from "../model/product-scoped-slides";
import { buildSectionSlideModel } from "../model/section-slide-model/section-slide-model";
import { sortSlidesForReview } from "../model/section-slide-model/section-slide-pagination";
import { headSlideDeckState, type HeadSlideQuery, slideDeckFallback } from "./head-slides-fallback";
import { MeetingSlideDeck } from "./slide-layout/meeting-slide-deck";

interface HeadSlidesClientBaseProps {
  readonly onNoticeChange?: ((visible: boolean) => void) | undefined;
  readonly slide?: SlideAddress | undefined;
  // When set, load the requested report period instead of the active period.
  readonly reportId?: string;
  // "product" aggregates every lead's content per product.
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

interface HeadSlideDeckResult {
  readonly weeklyQ: HeadSlideQuery<WeeklyReportGetResponse>;
  readonly activityQ: HeadSlideQuery<ActivityLiveResponse>;
  readonly needsActivityFallback: boolean;
  readonly activityMismatch: boolean;
  readonly slides: readonly MeetingSlide[];
}

interface SlideErrorQuery {
  readonly isError: boolean;
  readonly isSuccess: boolean;
  readonly error: unknown;
}

function hasActivityFallback(
  data: WeeklyReportGetResponse | undefined,
  enableActivity: boolean,
): boolean {
  if (!enableActivity || data === undefined) return false;
  if (data.status === "no-period" || data.archived || data.periodStatus === "published")
    return false;
  return data.leadSections.length === 0;
}

function activityRowMismatch(
  needsFallback: boolean,
  activity: ActivityLiveResponse | undefined,
  weekly: WeeklyReportGetResponse | undefined,
): boolean {
  if (!needsFallback || activity === undefined || weekly === undefined) return false;
  return weekly.status === "active" && activity.reportId !== weekly.reportId;
}

function useHeadSlideErrors(
  weeklyQ: SlideErrorQuery,
  activityQ: SlideErrorQuery,
  needsFallback: boolean,
): void {
  useQueryErrorHandler(weeklyQ, {
    event: "headSlides.weeklyReport.load_failed",
    component: "HeadSlidesClient",
    procedure: "weeklyReport.get",
  });
  useQueryErrorHandler(
    {
      isError: needsFallback && activityQ.isError,
      isSuccess: activityQ.isSuccess,
      error: activityQ.error,
    },
    {
      event: "headSlides.activity.load_failed",
      component: "HeadSlidesClient",
      procedure: "activity.live",
    },
  );
}

interface HeadDocumentSlideInput {
  readonly weekly: WeeklyReportGetResponse | undefined;
  readonly activity: ActivityLiveResponse | undefined;
  readonly scope: "lead" | "product";
  readonly needsActivityFallback: boolean;
  readonly locale: AppLocale;
}

function useHeadSlides(input: HeadDocumentSlideInput): readonly MeetingSlide[] {
  const { weekly, activity, scope, needsActivityFallback: fallback, locale } = input;
  const documentSlides = useMemo(() => {
    if (!weekly || weekly.status === "no-period") return [];
    if (weekly.leadSections.length > 0) {
      const base =
        scope === "product"
          ? buildProductScopedSlides(weekly.leadSections, locale)
          : weekly.leadSections.map((section) => buildSectionSlideModel(section, { locale }));
      return sortSlidesForReview(base);
    }
    if (!fallback || activity?.reportId !== weekly.reportId) return [];
    return sortSlidesForReview(activity.rows.map((row) => buildActivitySlideModel(row, locale)));
  }, [weekly, activity, scope, fallback, locale]);
  return useMemo(
    () =>
      layoutMeetingSlides(documentSlides.flatMap((slide) => meetingProducts(slide, scope, locale))),
    [documentSlides, scope, locale],
  );
}

function useHeadSlideDeck(props: SlideDeckArgs): HeadSlideDeckResult {
  const locale = useAppLocale();
  const trpc = useTRPC();
  const weeklyQ = useQuery(
    trpc.weeklyReport.get.queryOptions(props.reportId ? { reportId: props.reportId } : {}),
  );
  const fallback = hasActivityFallback(weeklyQ.data, props.enableActivity);
  const activityQ = useQuery({
    ...trpc.activity.live.queryOptions(),
    enabled: fallback,
  });
  useHeadSlideErrors(weeklyQ, activityQ, fallback);
  const mismatch = activityRowMismatch(fallback, activityQ.data, weeklyQ.data);
  const slides = useHeadSlides({
    weekly: weeklyQ.data,
    activity: activityQ.data,
    scope: props.scope,
    needsActivityFallback: fallback,
    locale,
  });
  return {
    weeklyQ,
    activityQ,
    needsActivityFallback: fallback,
    activityMismatch: mismatch,
    slides,
  };
}

interface HeadSlidesView {
  readonly fallback: ReactElement | null;
  readonly staleNotice: ReactElement | null;
}

// The header above the deck keeps quiet under this notice, so its retry repeats those reads too.
function DeckStaleNotice({
  onNoticeChange,
  ...stale
}: NonNullable<ReturnType<typeof staleReads>> & Pick<HeadSlidesClientProps, "onNoticeChange">) {
  useLayoutEffect(() => {
    onNoticeChange?.(true);
    return () => onNoticeChange?.(false);
  }, [onNoticeChange]);
  const refreshReport = useReportRefresh();
  return (
    <StaleDataNotice
      updatedAt={stale.updatedAt}
      retrying={stale.retrying}
      onRetry={() => {
        stale.retry();
        refreshReport();
      }}
    />
  );
}

function headSlidesView(
  deck: HeadSlideDeckResult,
  props: HeadSlidesClientProps,
  t: AppTranslator<"siteSlides">,
): HeadSlidesView {
  const stale = staleReads(
    deck.needsActivityFallback && !deck.activityMismatch
      ? [deck.weeklyQ, deck.activityQ]
      : [deck.weeklyQ],
  );
  const staleNotice = stale ? (
    <DeckStaleNotice {...stale} onNoticeChange={props.onNoticeChange} />
  ) : null;
  const fallback = slideDeckFallback(
    headSlideDeckState(deck.weeklyQ, deck.activityQ, {
      needsActivityFallback: deck.needsActivityFallback,
      activityMismatch: deck.activityMismatch,
      staleNotice,
    }),
    props.isFullscreen !== undefined && props.onToggle !== undefined ? "none" : "fullscreen",
    t,
  );
  return { fallback, staleNotice };
}

interface HeadSlidesDeckProps {
  readonly deck: HeadSlideDeckResult;
  readonly props: HeadSlidesClientProps;
  readonly selectedKey: string | null;
  readonly onSelect: (key: string | null) => void;
  readonly staleNotice: ReactElement | null;
}

function HeadSlidesDeck(props: HeadSlidesDeckProps): JSX.Element {
  const data = props.deck.weeklyQ.data;
  const recordOmissions = data?.status === "active" ? data.recordOmissions : null;
  return (
    <>
      {props.staleNotice}
      {recordOmissions === null ? null : <RecordOmissionNotice summary={recordOmissions} />}
      <MeetingSlideDeck
        pageKeys
        slides={props.deck.slides}
        slide={props.props.slide}
        selectedKey={props.selectedKey}
        onSelect={props.onSelect}
        deckRef={props.props.deckRef}
        fullscreenToggleRef={props.props.fullscreenToggleRef}
        isFullscreen={props.props.isFullscreen}
        onToggle={props.props.onToggle}
      />
    </>
  );
}

export function HeadSlidesClient(props: HeadSlidesClientProps = {}): JSX.Element {
  const t = useTranslations("siteSlides");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const deck = useHeadSlideDeck({
    reportId: props.reportId,
    scope: props.scope ?? "lead",
    enableActivity: props.enableActivity ?? true,
  });
  const view = headSlidesView(deck, props, t);
  if (view.fallback) return view.fallback;
  return (
    <HeadSlidesDeck
      deck={deck}
      props={props}
      selectedKey={selectedKey}
      onSelect={setSelectedKey}
      staleNotice={view.staleNotice}
    />
  );
}
