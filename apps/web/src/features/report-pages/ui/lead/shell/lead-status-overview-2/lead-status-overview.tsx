"use client";

import { useQuery } from "@tanstack/react-query";
import { type JSX, useContext } from "react";

import { useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import { useQueryErrorHandler } from "../../../../../../shared/hooks/query/use-query-error-handler";
import { isHeadLike } from "../../../../../../shared/lib/auth/role-predicates";
import { SessionContext } from "../../../../../../shared/lib/auth/session-provider";
import {
  formatClientErrorMessage,
  getClientErrorDetails,
} from "../../../../../../shared/lib/errors/client-error-reporting";
import { useTRPC } from "../../../../../../shared/lib/trpc/trpc-context";
import { PageState } from "../../../../../../shared/ui/feedback/page-state/page-state";
import {
  NoPeriodState,
  ReportNotFoundState,
} from "../../../../../../shared/ui/feedback/page-state/report-states";
import { DraftStageMemoryProvider, ItemReplyProvider } from "../../../../../report-sections";
import {
  LeadFormLoadError,
  LeadFormSharedContentError,
  LeadFormStaleNotice,
} from "../lead-form-load-error";
import { LeadFormSkeleton } from "../lead-form-loaded-inputs/lead-form-skeleton";
import { LeadFormUnavailable } from "../lead-form-unavailable";
import { LeadStatusOverviewContent } from "../lead-section-preview-auth/lead-status-overview-content";
import {
  deriveActiveIds,
  deriveTargetReportId,
} from "../retained-record-copy-form/use-lead-form-data-helpers";
import {
  type LeadFormEditorHandle,
  useLeadFormEditor,
} from "../use-lead-form-data/use-lead-form-editor";
import type { LeadFormStaleReads } from "../use-lead-form-data/use-lead-form-required-reads";
import { useLeadItemReplyPort } from "../use-lead-form-data/use-lead-item-reply-port";

export { buildStatusOverviewDetailsHref } from "../lead-section-preview-auth/lead-status-overview-content";

interface LeadStatusOverviewProps {
  readonly reportId?: string | undefined;
  readonly redirectToCanonical?: boolean | undefined;
}

function OverviewWithoutTarget({
  editor,
  activeAbsent,
}: {
  readonly editor: LeadFormEditorHandle;
  readonly activeAbsent: boolean;
}) {
  if (editor.status === "error") {
    return <LeadFormLoadError isRetrying={editor.isRetrying} onRetry={editor.retry} />;
  }
  if (!activeAbsent) return <LeadFormSkeleton mode="overview" />;
  return (
    <>
      <LeadFormStaleNotice stale={editor.status === "no-active" ? editor.stale : null} />
      <NoPeriodState />
    </>
  );
}

// One lost connection fails the form reads and the overview read together: one notice covers both.
function overviewStaleReads(
  editor: LeadFormEditorHandle,
  overviewQ: {
    readonly isError: boolean;
    readonly isFetching: boolean;
    readonly dataUpdatedAt: number;
    readonly refetch: () => Promise<unknown>;
  },
): LeadFormStaleReads | null {
  if (editor.status !== "ready" && editor.status !== "no-active") return null;
  const { stale } = editor;
  if (!stale || !overviewQ.isError) return stale ?? null;
  return {
    updatedAt: Math.min(stale.updatedAt, overviewQ.dataUpdatedAt),
    isRetrying: stale.isRetrying || overviewQ.isFetching,
    retry: () => Promise.all([stale.retry(), overviewQ.refetch()]),
  };
}

const sharedContentFailure = (editor: LeadFormEditorHandle) =>
  editor.status === "ready" ? editor.foreignContentFailure : null;

function OverviewUnavailable({
  error,
  isActiveReport,
  isRetrying,
  onRetry,
}: {
  readonly error: unknown;
  readonly isActiveReport: boolean;
  readonly isRetrying: boolean;
  readonly onRetry: () => void;
}) {
  const t = useTranslations("leadHeader");
  const locale = useAppLocale();
  if (getClientErrorDetails(error).isInvalidLink) {
    // The open week exists, so a refusal means that the lead has no section in it.
    return isActiveReport ? <LeadFormUnavailable /> : <ReportNotFoundState />;
  }
  return (
    <PageState
      title={t("page.unavailableTitle")}
      description={formatClientErrorMessage(t("page.loadFailed"), error, locale)}
      retry={{ label: t("page.tryAgain"), retrying: isRetrying, onRetry }}
    />
  );
}

export function LeadStatusOverview({
  reportId: pinnedReportId,
  redirectToCanonical,
}: LeadStatusOverviewProps): JSX.Element {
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
  });

  if (session?.isLoading || shouldRouteAway) return <LeadFormSkeleton mode="overview" />;
  if (!targetReportId)
    return <OverviewWithoutTarget editor={editor} activeAbsent={activeQ.data === null} />;
  // A refusal reads differently for the open week, so wait until getActive answers.
  if (overviewQ.isLoading || (!overviewQ.data && activeQ.isPending)) {
    return <LeadFormSkeleton mode="overview" />;
  }
  if (!overviewQ.data) {
    return (
      <OverviewUnavailable
        error={overviewQ.error}
        isActiveReport={targetReportId === activeReportId}
        isRetrying={overviewQ.isFetching}
        onRetry={() => void overviewQ.refetch()}
      />
    );
  }

  const stale = overviewStaleReads(editor, overviewQ);
  return (
    <DraftStageMemoryProvider memory={editor.status === "ready" ? editor.draft.stageMemory : null}>
      <ItemReplyProvider value={replyPort}>
        <LeadFormStaleNotice stale={stale} />
        <LeadFormSharedContentError query={sharedContentFailure(editor)} />
        <LeadStatusOverviewContent
          key={targetReportId}
          targetReportId={targetReportId}
          output={overviewQ.data}
          editor={editor}
          refreshError={overviewQ.isError && !stale}
          onRefresh={() => void overviewQ.refetch()}
        />
      </ItemReplyProvider>
    </DraftStageMemoryProvider>
  );
}
