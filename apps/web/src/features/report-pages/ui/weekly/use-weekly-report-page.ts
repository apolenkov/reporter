import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useContext, useMemo, useState } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { useQueryErrorHandler } from "../../../../shared/hooks/query/use-query-error-handler";
import { SessionContext } from "../../../../shared/lib/auth/session-provider";
import { invalidateReview } from "../../../../shared/lib/query/cache-keys";
import { useWasQueryHydratedThisNavigation } from "../../../../shared/lib/query/server-hydration-boundary";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import type { ReviewMode, SubmissionFilter } from "../../../review";
import { isSubmittedReviewableSection } from "../../../review";
import {
  useWeeklyReportMutations,
  type WeeklyReportMutations,
} from "./use-weekly-report-mutations";
import {
  useCanonicalReportRedirect,
  useReportDocumentTitle,
} from "./use-weekly-report-page-effects";
import {
  resolveTerminalNotice,
  type TerminalNotice,
} from "./weekly-report-content/weekly-report-page-helpers";
import {
  buildWeeklyReportPageView,
  type WeeklyReportPageView,
} from "./weekly-report-page-view/weekly-report-page-view";

interface UseWeeklyReportPageParams {
  readonly reportId?: string | undefined;
  readonly redirectToCanonical?: boolean | undefined;
  readonly canonicalBasePath: string;
  readonly authorId?: string | undefined;
  readonly scope: "product" | "lead";
  readonly reviewIntent?: boolean | undefined;
  readonly onReviewModeChange?: ((mode: ReviewMode) => void) | undefined;
}

interface WeeklyReportPageHandlers {
  readonly setSubmissionFilter: (next: SubmissionFilter) => void;
  readonly setReviewMode: (next: ReviewMode) => void;
  readonly publish: (onSuccess: () => void) => void;
  readonly reopen: (onSuccess: () => void) => void;
  readonly archive: (onSuccess: () => void) => void;
  readonly restore: () => void;
  readonly clearFailures: () => void;
}

interface WeeklyReportPageMutationState {
  // One guard for every lifecycle write on this page: publish, reopen, archive
  // and restore all transition the same period row, so any in-flight write
  // must lock the rest.
  readonly isLifecyclePending: boolean;
  readonly archiveLabel: string;
  readonly restoreLabel: string;
  readonly publishOrReopenFailure: string | undefined;
  readonly archiveFailure: string | undefined;
}

interface RefreshState {
  readonly retry: () => void;
  readonly retrying: boolean;
}

export type WeeklyReportPageState =
  | { readonly kind: "loading" }
  | { readonly kind: "notice"; readonly notice: TerminalNotice }
  | ({ readonly kind: "failed" } & RefreshState)
  | { readonly kind: "empty" }
  | ({
      readonly kind: "ready";
      readonly submissionFilter: SubmissionFilter;
      readonly reviewMode: ReviewMode;
      readonly reviewUnavailableNotice: string | null;
      readonly handlers: WeeklyReportPageHandlers;
      readonly mutationState: WeeklyReportPageMutationState;
      /** The last refresh failed; the report on screen is from `updatedAt`. */
      readonly stale: (RefreshState & { readonly updatedAt: number }) | null;
    } & WeeklyReportPageView);

// Scope to reportId when given; otherwise the session's active period.
function useWeeklyReportQuery(reportId: string | undefined, focusedAuthorId: string | null) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const options = trpc.weeklyReport.get.queryOptions(reportId ? { reportId } : {});
  const queryKeyId = JSON.stringify(options.queryKey);
  const hydratedNow = useWasQueryHydratedThisNavigation(queryClient, options.queryKey);
  const [hydration] = useState(() => ({
    queryKey: queryKeyId,
    hydrated: hydratedNow,
  }));
  const hydratedOnMount = hydration.queryKey === queryKeyId && hydration.hydrated;
  const weeklyQ = useQuery({
    ...options,
    // The active-period alias can change while its cached report remains fresh;
    // fresh server data for this navigation already answers that question.
    ...(reportId || hydratedOnMount ? {} : { staleTime: 0 }),
  });
  useQueryErrorHandler(weeklyQ, {
    event: "weeklyReport.get.load_failed",
    component: "WeeklyReportPage",
    procedure: "weeklyReport.get",
    context: { reportId: reportId ?? null, authorId: focusedAuthorId },
  });
  // `reportData` narrows off `no-period` / undefined so every downstream
  // consumer sees only loaded, active report data.
  const reportData = weeklyQ.data && weeklyQ.data.status !== "no-period" ? weeklyQ.data : undefined;
  return { weeklyQ, reportData, hydratedOnMount };
}

interface WeeklyReportPageViewArgs {
  readonly reportData: Parameters<typeof buildWeeklyReportPageView>[0] | undefined;
  readonly scope: "product" | "lead";
  readonly focusedAuthorId: string | null;
  readonly submissionFilter: SubmissionFilter;
}

function useWeeklyReportPageView({
  reportData,
  scope,
  focusedAuthorId,
  submissionFilter,
}: WeeklyReportPageViewArgs): WeeklyReportPageView | null {
  const locale = useAppLocale();
  const trpc = useTRPC();
  const qc = useQueryClient();
  const sessionState = useContext(SessionContext);
  const currentRole = sessionState?.user?.role ?? null;
  const currentUserId = sessionState?.user?.id ?? null;

  // Mapper chain is expensive; omit `reviewMode` so a pure Read|Review toggle
  // reuses the same view-model instead of re-running the full derivation.
  return useMemo(() => {
    if (!reportData) return null;
    return buildWeeklyReportPageView(reportData, {
      scope,
      currentRole,
      currentUserId,
      focusedAuthorId,
      submissionFilter,
      onReviewMutated: () => invalidateReview(qc, trpc),
      locale,
    });
  }, [
    reportData,
    scope,
    currentRole,
    currentUserId,
    focusedAuthorId,
    submissionFilter,
    qc,
    trpc,
    locale,
  ]);
}

// Client-only display preferences. `submitted` is effective only when review
// is enabled; `read` lands access-holders on the assembled report, and
// reviewers opt into per-record comments and section verdicts via the toggle.
function useReportViewPreferences() {
  const [submissionFilter, setSubmissionFilter] = useState<SubmissionFilter>("submitted");
  const [reviewMode, setReviewMode] = useState<ReviewMode>("read");
  return { submissionFilter, setSubmissionFilter, reviewMode, setReviewMode };
}

function readyState({
  view,
  submissionFilter,
  reviewMode,
  setSubmissionFilter,
  setReviewMode,
  mutations,
  reviewUnavailableNotice,
  stale,
  t,
}: {
  readonly view: WeeklyReportPageView;
  readonly submissionFilter: SubmissionFilter;
  readonly reviewMode: ReviewMode;
  readonly setSubmissionFilter: (next: SubmissionFilter) => void;
  readonly setReviewMode: (next: ReviewMode) => void;
  readonly mutations: WeeklyReportMutations;
  readonly reviewUnavailableNotice: string | null;
  readonly stale: Extract<WeeklyReportPageState, { kind: "ready" }>["stale"];
  readonly t: AppTranslator<"headReports">;
}): WeeklyReportPageState {
  return {
    kind: "ready",
    ...view,
    submissionFilter,
    reviewMode,
    reviewUnavailableNotice,
    stale,
    handlers: {
      setSubmissionFilter,
      setReviewMode,
      publish: (onSuccess) => mutations.publish(view.reportId, onSuccess),
      reopen: (onSuccess) => mutations.reopen(view.reportId, onSuccess),
      archive: (onSuccess) => mutations.archive(view.reportId, onSuccess),
      restore: () => mutations.restore(view.reportId),
      clearFailures: mutations.clearFailures,
    },
    mutationState: {
      isLifecyclePending:
        mutations.isPublishOrReopenPending ||
        mutations.isArchivePending ||
        mutations.isRestorePending,
      archiveLabel: mutations.isArchivePending ? t("shell.archiving") : t("shell.archive"),
      restoreLabel: mutations.isRestorePending ? t("shell.restoring") : t("shell.restore"),
      publishOrReopenFailure: mutations.publishOrReopenFailure,
      archiveFailure: mutations.archiveFailure,
    },
  };
}

function reviewUnavailableText(
  authorId: string | undefined,
  t: AppTranslator<"headReports">,
): string {
  return authorId ? t("shell.reviewUnavailableSection") : t("shell.reviewUnavailableReport");
}

function resolveReviewPreference({
  params,
  view,
  sections,
  localMode,
  t,
}: {
  readonly params: UseWeeklyReportPageParams;
  readonly view: WeeklyReportPageView;
  readonly sections: NonNullable<WeeklyReportPageViewArgs["reportData"]>["leadSections"];
  readonly localMode: ReviewMode;
  readonly t: AppTranslator<"headReports">;
}) {
  const targetedSection = sections.find((section) => section.authorId === params.authorId);
  const targetEligible = params.authorId
    ? targetedSection !== undefined &&
      isSubmittedReviewableSection({
        ...targetedSection,
        canReview: targetedSection.canReview ?? false,
      })
    : view.canReviewAny;
  const eligible =
    !view.archived &&
    view.periodStatus !== "published" &&
    view.reviewModel.context !== undefined &&
    targetEligible;
  const requested = params.onReviewModeChange
    ? params.reviewIntent === true
    : params.reviewIntent === true || localMode === "review";
  return {
    reviewMode: requested && eligible ? ("review" as const) : ("read" as const),
    reviewUnavailableNotice:
      params.reviewIntent && !eligible ? reviewUnavailableText(params.authorId, t) : null,
  };
}

// Discriminated-union return keeps early-return shell semantics: hooks always
// run; only the final derivation is gated on loaded, non-terminal data.
export function useWeeklyReportPage(params: UseWeeklyReportPageParams): WeeklyReportPageState {
  const t = useTranslations("headReports");
  const { reportId, redirectToCanonical, canonicalBasePath, scope } = params;
  const focusedAuthorId = params.authorId ?? null;
  const mutations = useWeeklyReportMutations();
  const preferences = useReportViewPreferences();

  const { weeklyQ, reportData, hydratedOnMount } = useWeeklyReportQuery(reportId, focusedAuthorId);
  useCanonicalReportRedirect({
    enabled: redirectToCanonical,
    reportId,
    resolvedReportId:
      (weeklyQ.isFetchedAfterMount || hydratedOnMount) &&
      weeklyQ.isSuccess &&
      !weeklyQ.isFetching &&
      weeklyQ.data.status === "active"
        ? weeklyQ.data.reportId
        : null,
    focusedAuthorId,
    canonicalBasePath,
  });

  useReportDocumentTitle(reportData);
  const view = useWeeklyReportPageView({
    reportData,
    scope,
    focusedAuthorId,
    submissionFilter: preferences.submissionFilter,
  });

  if (weeklyQ.isPending) return { kind: "loading" };

  const terminalNotice = resolveTerminalNotice(weeklyQ);
  if (terminalNotice) return { kind: "notice", notice: terminalNotice };

  const refresh = { retry: () => void weeklyQ.refetch(), retrying: weeklyQ.isFetching };
  if (weeklyQ.isError && !weeklyQ.data) return { kind: "failed", ...refresh };
  if (!view) return { kind: "empty" };

  return readyState({
    view,
    stale: weeklyQ.isError ? { ...refresh, updatedAt: weeklyQ.dataUpdatedAt } : null,
    mutations,
    t,
    ...preferences,
    ...resolveReviewPreference({
      params,
      view,
      sections: reportData?.leadSections ?? [],
      localMode: preferences.reviewMode,
      t,
    }),
    setReviewMode: params.onReviewModeChange ?? preferences.setReviewMode,
  });
}
