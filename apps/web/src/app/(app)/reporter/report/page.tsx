import { redirect } from "next/navigation";
import type { JSX } from "react";

import { LeadForm } from "../../../../features/report-pages";
import { canonicalLeadReportPath } from "../../../../shared/lib/navigation/canonical-lead-report-path";
import { pageMetadata } from "../../../../shared/server/organization/page-metadata";
import {
  prefetchActiveLeadReportId,
  prefetchedAuthUserId,
} from "../../../../shared/server/query/screen-prefetch";
import { ServerQueryBoundary } from "../../../../shared/server/query/server-query-boundary";
import {
  dehydrateServerQueryClient,
  getServerQueryContext,
} from "../../../../shared/server/query/server-query-context";

export const generateMetadata = pageMetadata("leadStatus");

interface Props {
  searchParams: Promise<Readonly<Record<string, string | string[] | undefined>>>;
}

function toSearchParams(
  query: Readonly<Record<string, string | string[] | undefined>>,
): URLSearchParams {
  return new URLSearchParams(
    Object.entries(query).flatMap(([key, value]) =>
      value === undefined ? [] : [value].flat().map((item) => [key, item]),
    ),
  );
}

// Addressable entry route. A page opened as a document goes to the active report
// address on the server; after a link the form replaces the address itself.
export default async function LeadReportPage({ searchParams }: Props): Promise<JSX.Element> {
  const query = await searchParams;
  const resolvedMode = query.mode === "slides" ? "slides" : "overview";
  const context = await getServerQueryContext();
  const activeReportId = context ? await prefetchActiveLeadReportId(context) : null;
  if (activeReportId !== null) {
    redirect(
      canonicalLeadReportPath(
        activeReportId,
        toSearchParams(query),
        resolvedMode === "slides" ? "slides" : undefined,
      ),
    );
  }
  const ownerUserId = context ? prefetchedAuthUserId(context) : null;
  const state = context ? dehydrateServerQueryClient(context.queryClient) : null;

  return (
    <ServerQueryBoundary state={state} ownerUserId={ownerUserId}>
      <main
        id="main-content"
        tabIndex={-1}
        className={`${resolvedMode === "overview" ? "lead-overview-route" : "flex-1"} bg-[var(--color-background)]`}
      >
        <div
          className={`mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 ${resolvedMode === "overview" ? "lead-overview-route-frame" : "py-6"}`}
        >
          {/* No Suspense here: the server streams a large boundary hidden behind its placeholder. */}
          <LeadForm redirectToCanonical mode={resolvedMode} />
        </div>
      </main>
    </ServerQueryBoundary>
  );
}
