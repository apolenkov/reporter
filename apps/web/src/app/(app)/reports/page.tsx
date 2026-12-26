import type { JSX } from "react";

import {
  prefetchedAuthUserId,
  prefetchReportsScreen,
} from "../../../shared/server/query/screen-prefetch";
import { ServerQueryBoundary } from "../../../shared/server/query/server-query-boundary";
import {
  dehydrateServerQueryClient,
  getServerQueryContext,
} from "../../../shared/server/query/server-query-context";
import { ReportsPageClient } from "./reports-page-client";

export default async function ReportsPage(): Promise<JSX.Element> {
  const context = await getServerQueryContext();
  if (context) await prefetchReportsScreen(context);
  const ownerUserId = context ? prefetchedAuthUserId(context) : null;
  const state = context ? dehydrateServerQueryClient(context.queryClient) : null;
  return (
    <ServerQueryBoundary state={state} ownerUserId={ownerUserId}>
      <main id="main-content" tabIndex={-1} className="flex-1 bg-[var(--color-background)]">
        <div className="mx-auto max-w-7xl px-[var(--app-gutter)] py-6">
          <ReportsPageClient />
        </div>
      </main>
    </ServerQueryBoundary>
  );
}
