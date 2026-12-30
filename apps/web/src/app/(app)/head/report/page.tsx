import type { JSX } from "react";

import { WeeklyReportPage } from "../../../../features/report-pages/ui/weekly/weekly-report-page/weekly-report-page";
import { pageMetadata } from "../../../../shared/server/organization/page-metadata";
import {
  prefetchedAuthUserId,
  prefetchHeadReportScreen,
} from "../../../../shared/server/query/screen-prefetch";
import { ServerQueryBoundary } from "../../../../shared/server/query/server-query-boundary";
import {
  dehydrateServerQueryClient,
  getServerQueryContext,
} from "../../../../shared/server/query/server-query-context";

export const generateMetadata = pageMetadata("headStatus");

interface Props {
  readonly searchParams: Promise<{ authorId?: string | string[] }>;
}

// Addressable entry route: the page replaces it with the active report URL
// once the current period is known.
export default async function HeadReportPage({ searchParams }: Props): Promise<JSX.Element> {
  const { authorId } = await searchParams;
  const resolvedAuthorId = typeof authorId === "string" ? authorId : undefined;
  const context = await getServerQueryContext();
  if (context) await prefetchHeadReportScreen(context);
  const ownerUserId = context ? prefetchedAuthUserId(context) : null;
  const state = context ? dehydrateServerQueryClient(context.queryClient) : null;

  return (
    <ServerQueryBoundary state={state} ownerUserId={ownerUserId}>
      <main id="main-content" tabIndex={-1} className="flex-1 bg-[var(--color-background)]">
        <div className="app-page-frame">
          <WeeklyReportPage authorId={resolvedAuthorId} redirectToCanonical />
        </div>
      </main>
    </ServerQueryBoundary>
  );
}
