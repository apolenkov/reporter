"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { type JSX, useContext } from "react";

import { useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import { useQueryErrorHandler } from "../../../../../../shared/hooks/query/use-query-error-handler";
import { isHeadLike } from "../../../../../../shared/lib/auth/role-predicates";
import { SessionContext } from "../../../../../../shared/lib/auth/session-provider";
import { formatClientErrorMessage } from "../../../../../../shared/lib/errors/client-error-reporting";
import { useTRPC } from "../../../../../../shared/lib/trpc/trpc-context";
import { LEAD_REPORT_ROUTE } from "../../../../../../shared/ui/navigation/nav-links/nav-links";
import { DraftStageMemoryProvider, ItemReplyProvider } from "../../../../../report-sections";
import { LeadFormEmptyState } from "../lead-form-empty-state";
import { LeadFormLoadError } from "../lead-form-load-error";
import { LeadStatusOverviewContent } from "../lead-section-preview-auth/lead-status-overview-content";
import {
  deriveActiveIds,
  deriveTargetReportId,
} from "../retained-record-copy-form/use-lead-form-data-helpers";
import {
  type LeadFormEditorHandle,
  useLeadFormEditor,
} from "../use-lead-form-data/use-lead-form-editor";
import { useLeadItemReplyPort } from "../use-lead-form-data/use-lead-item-reply-port";

export { buildStatusOverviewDetailsHref } from "../lead-section-preview-auth/lead-status-overview-content";

interface LeadStatusOverviewProps {
  readonly reportId?: string | undefined;
  readonly redirectToCanonical?: boolean | undefined;
}

function OverviewSkeleton() {
  const t = useTranslations("leadHeader");
  return (
    <div
      role="status"
      aria-label={t("page.loadingOverview")}
      className="space-y-3"
      data-layout-key="report-page"
      data-layout-stability="position-width"
    >
      <div className="h-12 animate-pulse motion-reduce:animate-none rounded-[var(--radius)] bg-[var(--color-muted)]" />
      {Array.from({ length: 3 }, (_, index) => (
        <div
          key={index}
          className="h-28 animate-pulse motion-reduce:animate-none rounded-[var(--radius)] bg-[var(--color-muted)]"
        />
      ))}
    </div>
  );
}

function OverviewUnavailable({
  message,
  onRetry,
}: {
  readonly message: string | null;
  readonly onRetry: () => void;
}) {
  const t = useTranslations("leadHeader");
  const action =
    "btn-press rounded-[var(--radius-pill)] border border-[var(--color-border-strong)] px-4 py-2 text-sm font-semibold";
  return (
    <section className="card-surface space-y-3 p-6" role="alert">
      <h1 className="text-xl font-semibold text-[var(--color-primary)]">
        {t("page.unavailableTitle")}
      </h1>
      {message ? <p className="text-sm">{message}</p> : null}
      <div className="flex flex-wrap gap-3">
        <button type="button" className={action} onClick={onRetry}>
          {t("page.tryAgain")}
        </button>
        <Link href={LEAD_REPORT_ROUTE} className={action}>
          {t("page.goToCurrent")}
        </Link>
      </div>
    </section>
  );
}

function OverviewWithoutTarget({
  editor,
  activeAbsent,
}: {
  readonly editor: LeadFormEditorHandle;
  readonly activeAbsent: boolean;
}) {
  const t = useTranslations("leadHeader");
  if (editor.status === "error") {
    return <LeadFormLoadError isRetrying={editor.isRetrying} onRetry={editor.retry} />;
  }
  if (activeAbsent) {
    return (
      <LeadFormEmptyState titleId="lead-overview-no-active-title" title={t("page.noActiveTitle")}>
        <p role="status" className="text-sm text-[var(--color-foreground)]">
          {t("page.noActiveText")}
        </p>
      </LeadFormEmptyState>
    );
  }
  return <OverviewSkeleton />;
}

export function LeadStatusOverview({
  reportId: pinnedReportId,
  redirectToCanonical,
}: LeadStatusOverviewProps): JSX.Element {
  const t = useTranslations("leadHeader");
  const locale = useAppLocale();
  const trpc = useTRPC();
  const session = useContext(SessionContext);
  const editor = useLeadFormEditor({
    reportId: pinnedReportId,
    redirectToCanonical,
    mode: "overview",
  });
  const activeQ = useQuery(trpc.reports.getActive.queryOptions());
  const { activeReportId } = deriveActiveIds(activeQ.data);
  const targetReportId = deriveTargetReportId(pinnedReportId, activeReportId);
  const shouldRouteAway = isHeadLike(session?.user?.role ?? null);
  const overviewQ = useQuery({
    ...trpc.leadForm.statusOverview.queryOptions({
      reportId: targetReportId ?? "",
    }),
    enabled: targetReportId !== null && !session?.isLoading && !shouldRouteAway,
    staleTime: 30_000,
  });
  const replyPort = useLeadItemReplyPort(
    editor.status === "ready" ? editor.draft.section.reportSectionId : null,
  );

  // The editor already reports a getActive failure (useLeadFormLoadErrors);
  // a second handler on the same query would toast and log it twice.
  useQueryErrorHandler(overviewQ, {
    event: "leadStatusOverview.load_failed",
    component: "LeadStatusOverview",
    procedure: "leadForm.statusOverview",
    context: { reportId: targetReportId },
    toastPrefix: t("page.loadFailed"),
  });

  if (session?.isLoading || shouldRouteAway) return <OverviewSkeleton />;
  if (!targetReportId)
    return <OverviewWithoutTarget editor={editor} activeAbsent={activeQ.data === null} />;
  if (overviewQ.isLoading) {
    return <OverviewSkeleton />;
  }
  if (!overviewQ.data) {
    return (
      <OverviewUnavailable
        message={
          overviewQ.isError
            ? formatClientErrorMessage(t("page.loadFailed"), overviewQ.error, locale)
            : null
        }
        onRetry={() => void overviewQ.refetch()}
      />
    );
  }

  return (
    <DraftStageMemoryProvider memory={editor.status === "ready" ? editor.draft.stageMemory : null}>
      <ItemReplyProvider value={replyPort}>
        <LeadStatusOverviewContent
          key={targetReportId}
          targetReportId={targetReportId}
          output={overviewQ.data}
          editor={editor}
          refreshError={overviewQ.isError}
          onRefresh={() => void overviewQ.refetch()}
        />
      </ItemReplyProvider>
    </DraftStageMemoryProvider>
  );
}
