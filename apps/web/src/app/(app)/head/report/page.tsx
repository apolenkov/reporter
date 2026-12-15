import type { JSX } from "react";

import { WeeklyReportPage } from "../../../../features/report-pages";

interface Props {
  searchParams: Promise<{ authorId?: string | string[] }>;
}

// Addressable entry route: the page replaces it with the active report URL
// once the current period is known.
export default async function HeadReportPage({ searchParams }: Props): Promise<JSX.Element> {
  const { authorId } = await searchParams;
  const resolvedAuthorId = typeof authorId === "string" ? authorId : undefined;

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen bg-[var(--color-background)]">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <WeeklyReportPage authorId={resolvedAuthorId} redirectToCanonical />
      </div>
    </main>
  );
}
