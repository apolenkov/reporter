import type { ActivityLiveResponse, WeeklyReportGetResponse } from "@weeklyreport/shared";
import type { ReactElement } from "react";

import type { AppTranslator } from "../../../i18n/provider";
import { PageState } from "../../../shared/ui/feedback/page-state/page-state";
import { SlideEmptyState } from "./slide-article-grid/slide-empty-state";
import { SlideSkeleton } from "./slide-layout/slide-skeleton";

export interface HeadSlideQuery<TData> {
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly isSuccess: boolean;
  readonly isFetching: boolean;
  readonly data: TData | undefined;
  readonly dataUpdatedAt: number;
  readonly error: unknown;
  readonly refetch: () => Promise<unknown>;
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

export function headSlideDeckState(
  weeklyQ: HeadSlideQuery<WeeklyReportGetResponse>,
  activityQ: HeadSlideQuery<ActivityLiveResponse>,
  extras: {
    readonly needsActivityFallback: boolean;
    readonly activityMismatch: boolean;
    readonly staleNotice: ReactElement | null;
  },
): SlideDeckState {
  const activityPending = activityQ.isLoading || (extras.activityMismatch && activityQ.isFetching);
  const activityError =
    activityQ.isError && (activityQ.data === undefined || extras.activityMismatch);
  return {
    isWeeklyLoading: weeklyQ.isLoading,
    isWeeklyError: weeklyQ.isError && weeklyQ.data === undefined,
    isWeeklyRetrying: weeklyQ.isFetching,
    onWeeklyRetry: () => {
      void weeklyQ.refetch();
    },
    hasPeriod: weeklyQ.data !== undefined && weeklyQ.data.status !== "no-period",
    needsActivityFallback: extras.needsActivityFallback,
    isActivityLoading: activityPending,
    isActivityError: activityError,
    isActivityRetrying: activityQ.isFetching,
    onActivityRetry: () => {
      void activityQ.refetch();
    },
    staleNotice: extras.staleNotice,
  };
}

interface SlideDeckErrorProps {
  readonly retrying: boolean;
  readonly onRetry: () => void;
  readonly t: AppTranslator<"siteSlides">;
}

function SlideDeckError(props: SlideDeckErrorProps): ReactElement {
  return (
    <PageState
      title={props.t("empty.loadErrorTitle")}
      titleAs="h2"
      description={props.t("empty.headLoadErrorMessage")}
      retry={{
        label: props.t("empty.retry"),
        pendingLabel: props.t("empty.retrying"),
        retrying: props.retrying,
        onRetry: props.onRetry,
      }}
    />
  );
}

function activityDeckFallback(
  state: SlideDeckState,
  toolbar: Parameters<typeof SlideSkeleton>[0]["toolbar"],
  t: AppTranslator<"siteSlides">,
): ReactElement | null {
  if (!state.needsActivityFallback) return null;
  if (state.isActivityLoading) return <SlideSkeleton toolbar={toolbar} />;
  if (!state.isActivityError) return null;
  return (
    <SlideDeckError retrying={state.isActivityRetrying} onRetry={state.onActivityRetry} t={t} />
  );
}

export function slideDeckFallback(
  state: SlideDeckState,
  toolbar: Parameters<typeof SlideSkeleton>[0]["toolbar"],
  t: AppTranslator<"siteSlides">,
): ReactElement | null {
  if (state.isWeeklyLoading) return <SlideSkeleton toolbar={toolbar} />;
  if (state.isWeeklyError) {
    return <SlideDeckError retrying={state.isWeeklyRetrying} onRetry={state.onWeeklyRetry} t={t} />;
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
  const fallback = activityDeckFallback(state, toolbar, t);
  if (!fallback || !state.staleNotice) return fallback;
  return (
    <>
      {state.staleNotice}
      {fallback}
    </>
  );
}
