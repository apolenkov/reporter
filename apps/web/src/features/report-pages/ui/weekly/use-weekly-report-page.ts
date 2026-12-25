import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useContext, useMemo, useState } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { SessionContext } from "../../../../shared/lib/auth/session-provider";
import { invalidateReview } from "../../../../shared/lib/query/cache-keys";
import type { TRPCProxy } from "../../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import type { ReviewMode, SubmissionFilter } from "../../../review";
import { isSubmittedReviewableSection } from "../../../review";
import {
  useWeeklyReportMutations,
  type WeeklyReportMutations,
} from "./use-weekly-report-mutations";
import {
  type ReportTitlePage,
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
import {
  freshActiveReportId,
  type ReportData,
  useWeeklyReportQuery,
  type WeeklyReportQueryState,
} from "./weekly-report-query-transition/use-weekly-report-query";

interface UseWeeklyReportPageParams {
  readonly reportId?: string | undefined;
  readonly redirectToCanonical?: boolean | undefined;
  readonly canonicalBasePath: string;
  readonly authorId?: string | undefined;
  readonly scope: "product" | "lead";
  readonly reviewIntent?: boolean | undefined;
  readonly onReviewModeChange?: ((mode: ReviewMode) => void) | undefined;
  readonly titlePage?: ReportTitlePage | undefined;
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

interface WeeklyReportPageViewArgs {
  readonly reportData: ReportData | undefined;
  readonly scope: "product" | "lead";
  readonly focusedAuthorId: string | null;
  readonly submissionFilter: SubmissionFilter;
}

function useSessionViewer() {
  const sessionState = useContext(SessionContext);
  return {
    currentRole: sessionState?.user?.role ?? null,
    currentUserId: sessionState?.user?.id ?? null,
  };
}

// A refetch command bound to the review cache keys this view notifies about.
function reviewRefresher(qc: QueryClient, trpc: TRPCProxy): () => void {
  return () => {
    invalidateReview(qc, trpc);
  };
}

// Mapper chain is expensive; omit `reviewMode` so a pure Read|Review toggle
// reuses the same view-model instead of re-running the full derivation.
function useWeeklyReportPageView(args: WeeklyReportPageViewArgs): WeeklyReportPageView | null {
  const { reportData, scope, focusedAuthorId, submissionFilter } = args;
  const locale = useAppLocale();
  const trpc = useTRPC();
  const qc = useQueryClient();
  const { currentRole, currentUserId } = useSessionViewer();
  return useMemo(() => {
    if (!reportData) return null;
    return buildWeeklyReportPageView(reportData, {
      scope,
      currentRole,
      currentUserId,
      focusedAuthorId,
      submissionFilter,
      onReviewMutated: reviewRefresher(qc, trpc),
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

interface ReadyStateArgs {
  readonly view: WeeklyReportPageView;
  readonly submissionFilter: SubmissionFilter;
  readonly reviewMode: ReviewMode;
  readonly setSubmissionFilter: (next: SubmissionFilter) => void;
  readonly setReviewMode: (next: ReviewMode) => void;
  readonly mutations: WeeklyReportMutations;
  readonly reviewUnavailableNotice: string | null;
  readonly stale: Extract<WeeklyReportPageState, { kind: "ready" }>["stale"];
  readonly t: AppTranslator<"headReports">;
}

function pageHandlers(args: ReadyStateArgs): WeeklyReportPageHandlers {
  const { view, mutations, setSubmissionFilter, setReviewMode } = args;
  return {
    setSubmissionFilter,
    setReviewMode,
    publish: (onSuccess) => {
      mutations.publish(view.reportId, onSuccess);
    },
    reopen: (onSuccess) => {
      mutations.reopen(view.reportId, onSuccess);
    },
    archive: (onSuccess) => {
      mutations.archive(view.reportId, onSuccess);
    },
    restore: () => {
      mutations.restore(view.reportId);
    },
    clearFailures: mutations.clearFailures,
  };
}

function lifecycleState(
  mutations: WeeklyReportMutations,
  t: AppTranslator<"headReports">,
): WeeklyReportPageMutationState {
  return {
    isLifecyclePending:
      mutations.isPublishOrReopenPending ||
      mutations.isArchivePending ||
      mutations.isRestorePending,
    archiveLabel: mutations.isArchivePending ? t("shell.archiving") : t("shell.archive"),
    restoreLabel: mutations.isRestorePending ? t("shell.restoring") : t("shell.restore"),
    publishOrReopenFailure: mutations.publishOrReopenFailure,
    archiveFailure: mutations.archiveFailure,
  };
}

function readyState(args: ReadyStateArgs): WeeklyReportPageState {
  return {
    kind: "ready",
    ...args.view,
    submissionFilter: args.submissionFilter,
    reviewMode: args.reviewMode,
    reviewUnavailableNotice: args.reviewUnavailableNotice,
    stale: args.stale,
    handlers: pageHandlers(args),
    mutationState: lifecycleState(args.mutations, args.t),
  };
}

function reviewUnavailableText(
  authorId: string | undefined,
  t: AppTranslator<"headReports">,
): string {
  return authorId ? t("shell.reviewUnavailableSection") : t("shell.reviewUnavailableReport");
}

type LeadSections = NonNullable<WeeklyReportPageViewArgs["reportData"]>["leadSections"];

// A targeted review needs that author's section; otherwise any reviewable one.
function isTargetEligible(
  authorId: string | undefined,
  view: WeeklyReportPageView,
  sections: LeadSections,
): boolean {
  if (!authorId) return view.canReviewAny;
  const section = sections.find((candidate) => candidate.authorId === authorId);
  if (section === undefined) return false;
  return isSubmittedReviewableSection({ ...section, canReview: section.canReview ?? false });
}

function isReviewRequested(params: UseWeeklyReportPageParams, localMode: ReviewMode): boolean {
  if (params.onReviewModeChange) return params.reviewIntent === true;
  return params.reviewIntent === true || localMode === "review";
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
  readonly sections: LeadSections;
  readonly localMode: ReviewMode;
  readonly t: AppTranslator<"headReports">;
}) {
  const targetEligible = isTargetEligible(params.authorId, view, sections);
  const eligible =
    !view.archived &&
    view.periodStatus !== "published" &&
    view.reviewModel.context !== undefined &&
    targetEligible;
  const requested = isReviewRequested(params, localMode);
  return {
    reviewMode: requested && eligible ? ("review" as const) : ("read" as const),
    reviewUnavailableNotice:
      params.reviewIntent && !eligible ? reviewUnavailableText(params.authorId, t) : null,
  };
}

function useLoadedReport(params: UseWeeklyReportPageParams, submissionFilter: SubmissionFilter) {
  const { reportId, redirectToCanonical, canonicalBasePath, scope } = params;
  const focusedAuthorId = params.authorId ?? null;
  const query = useWeeklyReportQuery(reportId, focusedAuthorId);
  useCanonicalReportRedirect({
    enabled: redirectToCanonical,
    reportId,
    resolvedReportId: freshActiveReportId(query),
    focusedAuthorId,
    canonicalBasePath,
  });
  const { weeklyQ, reportData } = query;
  useReportDocumentTitle(reportData, params.titlePage);
  const view = useWeeklyReportPageView({ reportData, scope, focusedAuthorId, submissionFilter });
  return { weeklyQ, reportData, view };
}

function blockedState(
  weeklyQ: WeeklyReportQueryState["weeklyQ"],
  refresh: () => RefreshState,
): WeeklyReportPageState | null {
  if (weeklyQ.isPending) return { kind: "loading" };
  const terminalNotice = resolveTerminalNotice(weeklyQ);
  if (terminalNotice) return { kind: "notice", notice: terminalNotice };
  if (weeklyQ.isError && !weeklyQ.data) return { kind: "failed", ...refresh() };
  return null;
}

// One "Retry" repeats every read the stale notice speaks for: the report,
// the week history and the acknowledgement rosters.
function useStaleRefresh(): () => void {
  const trpc = useTRPC();
  const qc = useQueryClient();
  return () => {
    const active = { type: "active" } as const;
    void qc.refetchQueries(trpc.weeklyReport.get.pathFilter(active));
    void qc.refetchQueries(trpc.reports.compiledHistory.pathFilter(active));
    void qc.refetchQueries(trpc.review.acknowledgements.pathFilter(active));
  };
}

// Discriminated-union return keeps early-return shell semantics: hooks always
// run; only the final derivation is gated on loaded, non-terminal data.
export function useWeeklyReportPage(params: UseWeeklyReportPageParams): WeeklyReportPageState {
  const t = useTranslations("headReports");
  const mutations = useWeeklyReportMutations();
  const refreshAll = useStaleRefresh();
  const preferences = useReportViewPreferences();
  const { weeklyQ, reportData, view } = useLoadedReport(params, preferences.submissionFilter);

  const refresh = () => ({
    retry: () => void weeklyQ.refetch(),
    retrying: weeklyQ.isFetching,
  });
  const blocked = blockedState(weeklyQ, refresh);
  if (blocked) return blocked;
  if (!view) return { kind: "empty" };

  const sections = reportData?.leadSections ?? [];
  const localMode = preferences.reviewMode;
  return readyState({
    view,
    stale: weeklyQ.isError
      ? { ...refresh(), retry: refreshAll, updatedAt: weeklyQ.dataUpdatedAt }
      : null,
    mutations,
    t,
    ...preferences,
    ...resolveReviewPreference({ params, view, sections, localMode, t }),
    setReviewMode: params.onReviewModeChange ?? preferences.setReviewMode,
  });
}
