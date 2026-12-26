import type { JSX } from "react";

import { HeadReportShell } from "../../../../../features/report-pages";
import { pageMetadata } from "../../../../../shared/server/organization/page-metadata";
import {
  prefetchedAuthUserId,
  prefetchHeadReportScreen,
} from "../../../../../shared/server/query/screen-prefetch";
import { ServerQueryBoundary } from "../../../../../shared/server/query/server-query-boundary";
import {
  dehydrateServerQueryClient,
  getServerQueryContext,
} from "../../../../../shared/server/query/server-query-context";

export const generateMetadata = pageMetadata("headReport");

interface Props {
  readonly params: Promise<{ reportId: string }>;
  readonly searchParams: Promise<{
    authorId?: string | string[];
    mode?: string | string[];
    review?: string | string[];
  }>;
}

export default async function HeadReportByIdPage({
  params,
  searchParams,
}: Props): Promise<JSX.Element> {
  const { reportId } = await params;
  const { authorId, mode: modeParam, review } = await searchParams;
  const mode = modeParam === "slides" ? "slides" : "form";
  const resolvedAuthorId = typeof authorId === "string" ? authorId : undefined;
  const context = await getServerQueryContext();
  if (context) await prefetchHeadReportScreen(context, reportId);
  const ownerUserId = context ? prefetchedAuthUserId(context) : null;
  const state = context ? dehydrateServerQueryClient(context.queryClient) : null;

  return (
    <ServerQueryBoundary state={state} ownerUserId={ownerUserId}>
      <main id="main-content" tabIndex={-1} className="flex-1 bg-[var(--color-background)]">
        <div className="mx-auto max-w-7xl px-[var(--app-gutter)] py-6">
          {/* No Suspense here: the server streams a large boundary hidden behind its placeholder. */}
          <HeadReportShell
            reportId={reportId}
            mode={mode}
            authorId={resolvedAuthorId}
            reviewIntent={review === "1"}
          />
        </div>
      </main>
    </ServerQueryBoundary>
  );
}
