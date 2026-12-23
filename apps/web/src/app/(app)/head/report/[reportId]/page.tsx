import { type JSX, Suspense } from "react";

import { HeadReportShell, WeeklyReportSkeleton } from "../../../../../features/report-pages";
import { pageMetadata } from "../../../../../shared/server/organization/page-metadata";

export const generateMetadata = pageMetadata("headReport");

interface Props {
  params: Promise<{ reportId: string }>;
  searchParams: Promise<{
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

  return (
    <main id="main-content" tabIndex={-1} className="flex-1 bg-[var(--color-background)]">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <Suspense fallback={<WeeklyReportSkeleton mode={mode} audience="head" />}>
          <HeadReportShell
            reportId={reportId}
            mode={mode}
            authorId={resolvedAuthorId}
            reviewIntent={review === "1"}
          />
        </Suspense>
      </div>
    </main>
  );
}
