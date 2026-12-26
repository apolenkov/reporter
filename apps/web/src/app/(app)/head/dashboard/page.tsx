import type { JSX } from "react";

import { DashboardPage } from "../../../../features/dashboard";
import { pageMetadata } from "../../../../shared/server/organization/page-metadata";
import {
  prefetchDashboardScreen,
  prefetchedAuthUserId,
} from "../../../../shared/server/query/screen-prefetch";
import { ServerQueryBoundary } from "../../../../shared/server/query/server-query-boundary";
import {
  dehydrateServerQueryClient,
  getServerQueryContext,
} from "../../../../shared/server/query/server-query-context";

export const generateMetadata = pageMetadata("dashboard");

export default async function HeadDashboardPage(): Promise<JSX.Element> {
  const context = await getServerQueryContext();
  if (context) await prefetchDashboardScreen(context);
  const ownerUserId = context ? prefetchedAuthUserId(context) : null;
  const state = context ? dehydrateServerQueryClient(context.queryClient) : null;
  return (
    <ServerQueryBoundary state={state} ownerUserId={ownerUserId}>
      <main
        id="main-content"
        tabIndex={-1}
        className="head-dashboard-route flex-1 bg-[var(--color-background)]"
      >
        <div className="mx-auto max-w-7xl px-[var(--app-gutter)] py-6">
          <DashboardPage />
        </div>
      </main>
    </ServerQueryBoundary>
  );
}
