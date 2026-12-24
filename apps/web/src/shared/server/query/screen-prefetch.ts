import "server-only";

import type { QueryExecuteOptions, QueryKey } from "@tanstack/react-query";
import type { ReportSectionReadModel, UserSession } from "@weeklyreport/shared";

import {
  prefetchServerInfiniteQuery,
  prefetchServerQuery,
  type ServerQueryContext,
} from "./server-query-context";

export async function prefetchAuthMe(context: ServerQueryContext): Promise<UserSession | null> {
  const options = context.trpc.auth.me.queryOptions();
  const state = context.queryClient.getQueryState(options.queryKey);
  if (state?.status === "error") return null;
  if (!state || state.status === "pending") await prefetchServerQuery(context, options);
  return context.queryClient.getQueryData<UserSession | null>(options.queryKey) ?? null;
}

/** Owner of the dehydrated screen data, read from the same server auth.me answer. */
export function prefetchedAuthUserId(context: ServerQueryContext): string | null {
  const options = context.trpc.auth.me.queryOptions();
  return context.queryClient.getQueryData<UserSession | null>(options.queryKey)?.userId ?? null;
}

function isHeadRouteRole(role: UserSession["role"]): boolean {
  return role === "head" || role === "admin";
}

function reopenPrefetches(context: ServerQueryContext): Promise<void>[] {
  const { admin } = context.trpc;
  return [
    prefetchServerQuery(context, admin.pendingReopenCount.queryOptions(undefined)),
    prefetchServerInfiniteQuery(
      context,
      admin.listReopenRequests.infiniteQueryOptions(
        { status: "pending" },
        { getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined },
      ),
    ),
    prefetchServerInfiniteQuery(
      context,
      admin.listReopenRequests.infiniteQueryOptions(
        { status: "pending", limit: 100 },
        { getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined },
      ),
    ),
  ];
}

export async function prefetchDashboardScreen(context: ServerQueryContext): Promise<void> {
  const session = await prefetchAuthMe(context);
  if (!session || !isHeadRouteRole(session.role)) return;
  const trpc = context.trpc;
  await Promise.all([
    prefetchServerQuery(context, trpc.review.dashboard.queryOptions()),
    prefetchServerQuery(context, trpc.weeklyReport.get.queryOptions({})),
    prefetchServerQuery(context, trpc.activity.live.queryOptions()),
    ...reopenPrefetches(context),
  ]);
}

export async function prefetchHeadReportScreen(
  context: ServerQueryContext,
  reportId?: string,
): Promise<void> {
  const session = await prefetchAuthMe(context);
  if (!session || !isHeadRouteRole(session.role)) return;
  const input = reportId ? { reportId } : {};
  await prefetchServerQuery(context, context.trpc.weeklyReport.get.queryOptions(input));
}

function readActiveReportId(context: ServerQueryContext): string | null {
  const options = context.trpc.reports.getActive.queryOptions();
  const active = context.queryClient.getQueryData<ReportSectionReadModel | null>(options.queryKey);
  return active?.reportId ?? null;
}

interface ReporterReportPrefetchInput {
  readonly reportId: string;
  readonly mode?: "overview" | "slides";
  readonly authorId?: string | undefined;
}

function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return value !== null && typeof value === "object";
}

function isByPeriodRead(data: unknown): boolean {
  return isObject(data) && isObject(data.section);
}

function isHistoryRead(data: unknown): boolean {
  return isObject(data) && Array.isArray(data.items);
}

function isCrossAuthorsRead(data: unknown): boolean {
  return Array.isArray(data);
}

// A malformed stub or a changed response shape must not reach a client select
// that expects the documented read model; drop it and let the browser retry.
async function prefetchIfValid<TQueryFnData, TError, TQueryKey extends QueryKey = QueryKey>(
  context: ServerQueryContext,
  options: QueryExecuteOptions<TQueryFnData, TError, TQueryFnData, TQueryFnData, TQueryKey>,
  isValid: (data: unknown) => boolean,
): Promise<void> {
  await prefetchServerQuery(context, options);
  const data = context.queryClient.getQueryData(options.queryKey);
  if (data !== undefined && !isValid(data)) {
    context.queryClient.removeQueries({ queryKey: options.queryKey, exact: true });
  }
}

function byPeriodOptions(
  context: ServerQueryContext,
  reportId: string,
  slidesAuthorId: string | undefined,
) {
  return slidesAuthorId === undefined
    ? context.trpc.leadForm.byPeriod.queryOptions({ reportId })
    : context.trpc.leadForm.byPeriod.queryOptions({ reportId, authorId: slidesAuthorId });
}

async function prefetchReporterTargetReads(
  context: ServerQueryContext,
  input: ReporterReportPrefetchInput,
): Promise<void> {
  const trpc = context.trpc;
  const targetReportId = input.reportId;
  const byPeriod = prefetchIfValid(
    context,
    byPeriodOptions(context, targetReportId, input.mode === "slides" ? input.authorId : undefined),
    isByPeriodRead,
  );
  const crossAuthors = prefetchIfValid(
    context,
    trpc.leadForm.crossAuthors.queryOptions({ reportId: targetReportId }),
    isCrossAuthorsRead,
  );
  if (input.mode === "slides") {
    await Promise.all([byPeriod, crossAuthors]);
    return;
  }
  await Promise.all([
    byPeriod,
    crossAuthors,
    prefetchServerQuery(
      context,
      trpc.leadForm.statusOverview.queryOptions({ reportId: targetReportId }),
    ),
  ]);
}

async function prefetchReporterSupportingReads(context: ServerQueryContext): Promise<void> {
  const trpc = context.trpc;
  await Promise.all([
    prefetchIfValid(context, trpc.reports.myHistory.queryOptions({ limit: 50 }), isHistoryRead),
    prefetchIfValid(context, trpc.leadForm.viewSettings.queryOptions(), isObject),
  ]);
}

/**
 * The open week of a lead, or null when it is not known. The entry route sends the reader to its
 * address at once, so only a screen without an open week needs the other reads.
 */
export async function prefetchActiveLeadReportId(
  context: ServerQueryContext,
): Promise<string | null> {
  const session = await prefetchAuthMe(context);
  if (session?.role !== "lead") return null;
  await prefetchServerQuery(context, context.trpc.reports.getActive.queryOptions());
  const activeReportId = readActiveReportId(context);
  if (activeReportId === null) await prefetchReporterSupportingReads(context);
  return activeReportId;
}

export async function prefetchReporterReportScreen(
  context: ServerQueryContext,
  input: ReporterReportPrefetchInput,
): Promise<void> {
  const session = await prefetchAuthMe(context);
  if (session?.role !== "lead") return;
  await Promise.all([
    prefetchServerQuery(context, context.trpc.reports.getActive.queryOptions()),
    prefetchReporterSupportingReads(context),
    prefetchReporterTargetReads(context, input),
  ]);
}

export async function prefetchReportsScreen(context: ServerQueryContext): Promise<void> {
  const session = await prefetchAuthMe(context);
  if (!session) return;
  const trpc = context.trpc;
  if (session.role === "lead") {
    await prefetchServerInfiniteQuery(
      context,
      trpc.reports.myHistory.infiniteQueryOptions(
        { limit: 50 },
        { getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined },
      ),
    );
    return;
  }
  const compiledHistoryRoles: readonly UserSession["role"][] = ["head", "admin", "viewer"];
  if (compiledHistoryRoles.includes(session.role)) {
    await prefetchServerQuery(
      context,
      trpc.reports.compiledHistory.queryOptions({ includeArchive: false }),
    );
  }
}
