import { type JSX, Suspense } from "react";

import { WeeklyReportSkeleton } from "../../../../features/report-pages";
import { ViewerReportShell } from "../../../../features/viewer";
import { pageMetadata } from "../../../../shared/server/organization/page-metadata";

export const generateMetadata = pageMetadata("report");

interface Props {
  readonly params: Promise<{ reportId: string }>;
  readonly searchParams: Promise<{
    authorId?: string | string[];
    mode?: string | string[];
  }>;
}

// Read-only ViewerReportShell; mutation affordances stay off the viewer.
export default async function PublishedReportPage({
  params,
  searchParams,
}: Props): Promise<JSX.Element> {
  const { reportId } = await params;
  const { authorId, mode: modeParam } = await searchParams;
  const mode = modeParam === "slides" ? "slides" : "form";
  const resolvedAuthorId = typeof authorId === "string" ? authorId : undefined;

  return (
    <main id="main-content" tabIndex={-1} className="flex-1 bg-[var(--color-background)]">
      <div className="mx-auto max-w-7xl space-y-4 px-[var(--app-gutter)] py-6">
        <Suspense fallback={<WeeklyReportSkeleton mode={mode} audience="viewer" />}>
          <ViewerReportShell reportId={reportId} mode={mode} authorId={resolvedAuthorId} />
        </Suspense>
      </div>
    </main>
  );
}
