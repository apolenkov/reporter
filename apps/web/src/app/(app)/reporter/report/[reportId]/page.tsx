import { redirect } from "next/navigation";
import type { JSX } from "react";

import { LeadForm } from "../../../../../features/report-pages";
import { pageMetadata } from "../../../../../shared/server/organization/page-metadata";
import {
  prefetchedAuthUserId,
  prefetchReporterReportScreen,
} from "../../../../../shared/server/query/screen-prefetch";
import { ServerQueryBoundary } from "../../../../../shared/server/query/server-query-boundary";
import type { ServerQueryContext } from "../../../../../shared/server/query/server-query-context";
import {
  dehydrateServerQueryClient,
  getServerQueryContext,
} from "../../../../../shared/server/query/server-query-context";
import { LEAD_REPORT_ROUTE } from "../../../../../shared/ui/navigation/nav-links/nav-links";

export const generateMetadata = pageMetadata("leadReport");

interface Props {
  readonly params: Promise<{ reportId: string }>;
  readonly searchParams: Promise<{
    mode?: string | string[];
    authorId?: string | string[];
    feedback?: string | string[];
    feedbackUrl?: string | string[];
    agentationSession?: string | string[];
    agentationAnnotation?: string | string[];
  }>;
}

const PRESERVED_QUERY_KEYS = [
  "feedback",
  "feedbackUrl",
  "agentationSession",
  "agentationAnnotation",
] as const;

function preservedSearchParams(query: Awaited<Props["searchParams"]>): URLSearchParams {
  const preserved = new URLSearchParams();
  for (const key of PRESERVED_QUERY_KEYS) {
    const value = query[key];
    if (typeof value === "string" && value) preserved.set(key, value);
  }
  return preserved;
}

// Soft brand wash under the form chrome; fades into page background by 160px.
const LEAD_FORM_PAGE_BG =
  "bg-[linear-gradient(180deg,color-mix(in_srgb,var(--color-brand-green)_4%,transparent)_0%,var(--color-background)_10rem)]";

function screenHydration(context: ServerQueryContext | null) {
  return {
    ownerUserId: context ? prefetchedAuthUserId(context) : null,
    state: context ? dehydrateServerQueryClient(context.queryClient) : null,
  };
}

type ReportMode = "slides" | "overview";

function redirectInvalidMode(
  reportId: string,
  query: Awaited<Props["searchParams"]>,
  resolvedMode: ReportMode,
): void {
  const { mode } = query;
  if (typeof mode !== "string" || !mode || resolvedMode === mode) return;
  const preserved = preservedSearchParams(query);
  const suffix = preserved.size > 0 ? `?${preserved.toString()}` : "";
  redirect(`${LEAD_REPORT_ROUTE}/${encodeURIComponent(reportId)}${suffix}`);
}

async function prefetchedHydration(request: {
  readonly reportId: string;
  readonly mode: ReportMode;
  readonly authorId: string | undefined;
}) {
  const context = await getServerQueryContext();
  if (context) await prefetchReporterReportScreen(context, request);
  return screenHydration(context);
}

function LeadReportFrame({
  reportId,
  mode,
}: {
  readonly reportId: string;
  readonly mode: ReportMode;
}) {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className={`${mode === "overview" ? "lead-overview-route" : "flex-1"} ${LEAD_FORM_PAGE_BG}`}
    >
      <div
        className={`mx-auto max-w-7xl px-[var(--app-gutter)] ${mode === "overview" ? "lead-overview-route-frame" : "py-6"}`}
      >
        {/* No Suspense here: the server streams a large boundary hidden behind its placeholder. */}
        <LeadForm reportId={reportId} mode={mode} />
      </div>
    </main>
  );
}

export default async function LeadReportByIdPage({
  params,
  searchParams,
}: Props): Promise<JSX.Element> {
  const { reportId } = await params;
  const query = await searchParams;
  const { mode, authorId } = query;
  const resolvedMode = mode === "slides" ? mode : "overview";
  redirectInvalidMode(reportId, query, resolvedMode);
  const { ownerUserId, state } = await prefetchedHydration({
    reportId,
    mode: resolvedMode,
    authorId: typeof authorId === "string" ? authorId : undefined,
  });

  return (
    <ServerQueryBoundary state={state} ownerUserId={ownerUserId}>
      <LeadReportFrame reportId={reportId} mode={resolvedMode} />
    </ServerQueryBoundary>
  );
}
