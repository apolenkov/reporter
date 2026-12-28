"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { LeadStatusOverviewOutput } from "@weeklyreport/shared";
import { type ContextType, type JSX, useContext, useState } from "react";

import { useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import { useQueryErrorHandler } from "../../../../../../shared/hooks/query/use-query-error-handler";
import { isHeadLike } from "../../../../../../shared/lib/auth/role-predicates";
import { SessionContext } from "../../../../../../shared/lib/auth/session-provider";
import {
  formatClientErrorMessage,
  getClientErrorDetails,
} from "../../../../../../shared/lib/errors/client-error-reporting";
import type { TRPCProxy } from "../../../../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../../../../shared/lib/trpc/trpc-context";
import { PageState } from "../../../../../../shared/ui/feedback/page-state/page-state";
import {
  NoPeriodState,
  ReportNotFoundState,
} from "../../../../../../shared/ui/feedback/page-state/report-states";
import { PageStaleContext } from "../../../../../../shared/ui/feedback/stale-data/page-stale";
import {
  DraftStageMemoryProvider,
  type ItemReplyPort,
  ItemReplyProvider,
} from "../../../../../report-sections";
import { useSlidesPreload } from "../../../../../slides";
import {
  LeadFormLoadError,
  LeadFormSharedContentError,
  LeadFormStaleNotice,
} from "../lead-form-load-error";
import { LeadFormSkeleton } from "../lead-form-loaded-inputs/skeletons/lead-form-skeleton";
import { LeadFormUnavailable } from "../lead-form-unavailable";
import { LeadStatusOverviewContent } from "../lead-section-preview-auth/lead-status-overview-content/lead-status-overview-content";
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

export { buildStatusOverviewDetailsHref } from "../lead-section-preview-auth/lead-status-overview-content/lead-status-overview-content";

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
// The notice speaks for the whole screen and silences the register's own line,
// so its retry repeats the register read too.
function overviewStaleReads(
  editor: LeadFormEditorHandle,
  overviewQ: {
    readonly isError: boolean;
    readonly isFetching: boolean;
    readonly dataUpdatedAt: number;
    readonly refetch: () => Promise<unknown>;
  },
  refreshRegister: () => Promise<unknown>,
): LeadFormStaleReads | null {
  if (editor.status !== "ready" && editor.status !== "no-active") return null;
  const { stale } = editor;
  if (!stale) return null;
  const failedOverview = overviewQ.isError ? overviewQ : null;
  return {
    updatedAt: Math.min(stale.updatedAt, failedOverview?.dataUpdatedAt ?? stale.updatedAt),
    isRetrying: stale.isRetrying || failedOverview?.isFetching === true,
    retry: () => Promise.all([stale.retry(), failedOverview?.refetch(), refreshRegister()]),
  };
}

// The open-work register is read apart from the form. The refresh warning silences its line
// the same way as the notice does, so that retry repeats the register read too.
function useOverviewStaleReads(
  editor: LeadFormEditorHandle,
  overviewQ: Parameters<typeof overviewStaleReads>[1],
) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const refreshRegister = () =>
    queryClient.refetchQueries(trpc.leadForm.openWork.pathFilter({ type: "active" }));
  const stale = overviewStaleReads(editor, overviewQ, refreshRegister);
  return {
    stale,
    // One message per screen: the notice when the form itself is stale, the refresh warning otherwise.
    refreshError: overviewQ.isError && stale === null,
    refreshAll: () => void Promise.all([overviewQ.refetch(), refreshRegister()]),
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

interface OverviewReads {
  readonly activeQ: { readonly data?: unknown; readonly isPending: boolean };
  readonly overviewQ: {
    readonly data?: LeadStatusOverviewOutput | undefined;
    readonly error: unknown;
    readonly isError: boolean;
    readonly isSuccess: boolean;
    readonly isFetching: boolean;
    readonly isLoading: boolean;
    readonly dataUpdatedAt: number;
    readonly refetch: () => Promise<unknown>;
  };
  readonly activeReportId: string | null;
  readonly targetReportId: string | null;
  readonly holdsSkeleton: boolean;
}

interface LeadStatusOverviewReads extends OverviewReads {
  readonly editor: LeadFormEditorHandle;
  readonly replyPort: ItemReplyPort;
}

// A refusal that opens nothing is the "no section that week" state the page
// already shows, and a retry cannot fix it; byPeriod filters the same refusal
// (leadFormErrorSources). Other failures keep logging as before.
function overviewErrorLogSource(overviewQ: OverviewReads["overviewQ"]): {
  readonly isError: boolean;
  readonly isSuccess: boolean;
  readonly error: unknown;
} {
  return {
    isError: overviewQ.isError && !getClientErrorDetails(overviewQ.error).isInvalidLink,
    isSuccess: overviewQ.isSuccess,
    error: overviewQ.error,
  };
}

function useOverviewReads(
  pinnedReportId: string | undefined,
  trpc: TRPCProxy,
  session: ContextType<typeof SessionContext>,
): OverviewReads {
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
  const holdsSkeleton = Boolean(session?.isLoading) || shouldRouteAway;
  return { activeQ, overviewQ, activeReportId, targetReportId, holdsSkeleton };
}

function useLeadStatusOverviewReads({
  reportId: pinnedReportId,
  redirectToCanonical,
}: LeadStatusOverviewProps): LeadStatusOverviewReads {
  const trpc = useTRPC();
  const session = useContext(SessionContext);
  const editor = useLeadFormEditor({
    reportId: pinnedReportId,
    redirectToCanonical,
    mode: "overview",
  });
  const reads = useOverviewReads(pinnedReportId, trpc, session);
  const replyPort = useLeadItemReplyPort(
    editor.status === "ready" ? editor.draft.section.reportSectionId : null,
  );

  // The editor already reports a getActive failure (useLeadFormLoadErrors);
  // a second handler on the same query would toast and log it twice.
  useQueryErrorHandler(overviewErrorLogSource(reads.overviewQ), {
    event: "leadStatusOverview.load_failed",
    component: "LeadStatusOverview",
    procedure: "leadForm.statusOverview",
    context: { reportId: reads.targetReportId },
  });

  return { ...reads, editor, replyPort };
}

// A refusal reads differently for the open week, so wait until getActive answers.
function awaitsOverview({ overviewQ, activeQ }: LeadStatusOverviewReads): boolean {
  return overviewQ.isLoading || (!overviewQ.data && activeQ.isPending);
}

interface LoadedOverviewProps {
  readonly reads: LeadStatusOverviewReads;
  readonly targetReportId: string;
  readonly output: LeadStatusOverviewOutput;
}

function LoadedOverview({ reads, targetReportId, output }: LoadedOverviewProps) {
  const { editor, overviewQ, replyPort } = reads;
  useSlidesPreload("lead", editor.status === "ready");
  const { stale, refreshError, refreshAll } = useOverviewStaleReads(editor, overviewQ);
  return (
    <DraftStageMemoryProvider memory={editor.status === "ready" ? editor.draft.stageMemory : null}>
      <ItemReplyProvider value={replyPort}>
        <LeadFormStaleNotice stale={stale} />
        <LeadFormSharedContentError query={sharedContentFailure(editor)} />
        <PageStaleContext.Provider value={stale !== null || refreshError}>
          <LeadStatusOverviewContent
            key={targetReportId}
            targetReportId={targetReportId}
            output={output}
            editor={editor}
            refreshError={refreshError}
            onRefresh={refreshAll}
          />
        </PageStaleContext.Provider>
      </ItemReplyProvider>
    </DraftStageMemoryProvider>
  );
}

// Wait for the draft once per report. A replacement can temporarily reset the
// editor while the open form still holds text needed by the recovery panel.
function InitialDraft(props: LoadedOverviewProps) {
  const waiting = props.reads.editor.status === "loading";
  const [opened, setOpened] = useState(!waiting);
  if (!opened && waiting) return <LeadFormSkeleton mode="overview" />;
  if (!opened) setOpened(true);
  return <LoadedOverview {...props} />;
}

export function LeadStatusOverview(props: LeadStatusOverviewProps): JSX.Element {
  const reads = useLeadStatusOverviewReads(props);
  const { editor, activeQ, overviewQ, activeReportId, targetReportId } = reads;

  if (reads.holdsSkeleton) return <LeadFormSkeleton mode="overview" />;
  if (!targetReportId)
    return <OverviewWithoutTarget editor={editor} activeAbsent={activeQ.data === null} />;
  if (awaitsOverview(reads)) return <LeadFormSkeleton mode="overview" />;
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
  return (
    <InitialDraft
      key={targetReportId}
      reads={reads}
      targetReportId={targetReportId}
      output={overviewQ.data}
    />
  );
}
