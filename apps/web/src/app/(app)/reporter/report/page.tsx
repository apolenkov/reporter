import { redirect } from "next/navigation";
import type { JSX } from "react";

import { LeadForm } from "../../../../features/report-pages/ui/lead/shell/lead-form-unfinished-save/lead-form";
import { canonicalLeadReportPath } from "../../../../shared/lib/navigation/canonical-lead-report-path";
import { pageMetadata } from "../../../../shared/server/organization/page-metadata";
import {
  prefetchActiveLeadReportId,
  prefetchedAuthUserId,
} from "../../../../shared/server/query/screen-prefetch";
import { ServerQueryBoundary } from "../../../../shared/server/query/server-query-boundary";
import type { ServerQueryContext } from "../../../../shared/server/query/server-query-context";
import {
  dehydrateServerQueryClient,
  getServerQueryContext,
} from "../../../../shared/server/query/server-query-context";

export const generateMetadata = pageMetadata("leadStatus");

interface Props {
  readonly searchParams: Promise<Readonly<Record<string, string | string[] | undefined>>>;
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

async function redirectToActiveReport(
  context: ServerQueryContext | null,
  query: Awaited<Props["searchParams"]>,
  resolvedMode: "slides" | "overview",
): Promise<void> {
  const activeReportId = context ? await prefetchActiveLeadReportId(context) : null;
  if (activeReportId === null) return;
  redirect(
    canonicalLeadReportPath(
      activeReportId,
      toSearchParams(query),
      resolvedMode === "slides" ? "slides" : undefined,
    ),
  );
}

function screenHydration(context: ServerQueryContext | null) {
  return {
    ownerUserId: context ? prefetchedAuthUserId(context) : null,
    state: context ? dehydrateServerQueryClient(context.queryClient) : null,
  };
}

function LeadReportFrame({ mode }: { readonly mode: "slides" | "overview" }) {
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className={`${mode === "overview" ? "lead-overview-route" : "flex-1"} bg-[var(--color-background)]`}
    >
      <div className={`app-page-frame ${mode === "overview" ? "lead-overview-route-frame" : ""}`}>
        {/* No Suspense here: the server streams a large boundary hidden behind its placeholder. */}
        <LeadForm redirectToCanonical mode={mode} />
      </div>
    </main>
  );
}

// Addressable entry route. A page opened as a document goes to the active report
// address on the server; after a link the form replaces the address itself.
export default async function LeadReportPage({ searchParams }: Props): Promise<JSX.Element> {
  const query = await searchParams;
  const resolvedMode = query.mode === "slides" ? "slides" : "overview";
  const context = await getServerQueryContext();
  await redirectToActiveReport(context, query, resolvedMode);
  const { ownerUserId, state } = screenHydration(context);

  return (
    <ServerQueryBoundary state={state} ownerUserId={ownerUserId}>
      <LeadReportFrame mode={resolvedMode} />
    </ServerQueryBoundary>
  );
}
