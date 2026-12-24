"use client";

import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import { useRouter, useSearchParams } from "next/navigation";
import { type JSX, type ReactNode, Suspense, useEffect } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useQueryErrorHandler } from "../../../../shared/hooks/query/use-query-error-handler";
import { getScalarSearchParam } from "../../../../shared/lib/navigation/scalar-search-param";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { PageState } from "../../../../shared/ui/feedback/page-state/page-state";
import { REPORTS_ROUTE } from "../../../../shared/ui/navigation/nav-links/nav-links";

// Resolve the viewer-specific destination through the existing browser tRPC
// query, then preserve the recovery marker while replacing this entry route.
function ReportsLatestShell({ children }: { readonly children: ReactNode }) {
  return (
    <main id="main-content" tabIndex={-1} className="flex-1 bg-[var(--color-background)]">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">{children}</div>
    </main>
  );
}

function ResolvingStatus() {
  const t = useTranslations("headReports");
  return (
    <div
      className="space-y-4 py-4"
      role="status"
      aria-live="polite"
      aria-label={t("latest.openingAria")}
    >
      <span className="sr-only">{t("latest.openingText")}</span>
      <div aria-hidden="true" className="space-y-4">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    </div>
  );
}

interface ReportsLatestBodyProps {
  readonly isResolving: boolean;
  readonly isError: boolean;
  readonly isRetrying: boolean;
  readonly onRetry: () => void;
}

function ReportsLatestBody({
  isResolving,
  isError,
  isRetrying,
  onRetry,
}: ReportsLatestBodyProps): JSX.Element {
  const t = useTranslations("headReports");
  const tSite = useTranslations("site");
  if (isResolving) {
    return <ResolvingStatus />;
  }
  if (isError) {
    return (
      <PageState
        title={t("latest.unavailableTitle")}
        description={t("latest.unavailableBody")}
        retry={{ label: t("latest.tryAgain"), retrying: isRetrying, onRetry }}
      />
    );
  }
  return (
    <PageState
      title={t("latest.emptyTitle")}
      description={t("latest.emptyBody")}
      links={[{ href: REPORTS_ROUTE, label: tSite("states.history") }]}
    />
  );
}

function useLatestReportRedirect() {
  const trpc = useTRPC();
  const router = useRouter();
  const searchParams = useSearchParams();
  const recovery = getScalarSearchParam(searchParams, "recovery") === "1" ? "1" : "0";

  const latestQ = useQuery(trpc.reports.latestForViewer.queryOptions());
  useQueryErrorHandler(latestQ, {
    event: "reports.latest_for_viewer.load_failed",
    component: "ReportsLatestContent",
    procedure: "reports.latestForViewer",
  });

  const reportId = latestQ.data?.reportId ?? null;

  useEffect(() => {
    if (reportId) {
      router.replace(`${REPORTS_ROUTE}/${reportId}?source=status&recovery=${recovery}`, {
        scroll: false,
      });
    }
  }, [reportId, router, recovery]);

  return { latestQ, reportId };
}

function ReportsLatestContent() {
  const { latestQ, reportId } = useLatestReportRedirect();
  const isResolving = latestQ.isLoading || reportId !== null;

  return (
    <ReportsLatestShell>
      <ReportsLatestBody
        isResolving={isResolving}
        isError={latestQ.isError}
        isRetrying={latestQ.isFetching}
        onRetry={() => {
          void latestQ.refetch().catch(() => undefined);
        }}
      />
    </ReportsLatestShell>
  );
}

export default function ReportsLatestPage(): JSX.Element {
  return (
    <Suspense
      fallback={
        <ReportsLatestShell>
          <ResolvingStatus />
        </ReportsLatestShell>
      }
    >
      <ReportsLatestContent />
    </Suspense>
  );
}
