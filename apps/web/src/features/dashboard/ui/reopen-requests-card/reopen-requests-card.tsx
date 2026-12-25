"use client";

import {
  type QueryClient,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { type ComponentProps, type JSX, type RefObject, useMemo } from "react";
import { toast } from "sonner";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { useFocusAfterRowRemoved } from "../../../../shared/hooks/browser/use-focus-after-row-removed";
import { type KeyedNotes, useKeyedNotes } from "../../../../shared/hooks/drafts/use-keyed-notes";
import { mutationErrorMessage } from "../../../../shared/lib/errors/mutation-error-message";
import { REOPEN_BLOCK_ID } from "../../../../shared/lib/navigation/dashboard-view-state";
import {
  invalidateLeadForm,
  invalidateSubmissionDashboard,
} from "../../../../shared/lib/query/cache-keys";
import type { TRPCProxy } from "../../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { useStaleReadRegistration } from "../../../../shared/ui/feedback/stale-data/stale-reads-registry";
import { DashboardPanelIssue } from "../dashboard-panel-state";
import { ReopenRequestRow } from "../dashboard-source-slot/reopen-request-row";
import {
  pendingCountLabel,
  ReopenRequestsLoading,
  ReopenRequestsPaging,
} from "./reopen-requests-paging";

type DashboardReopenRequest = ComponentProps<typeof ReopenRequestRow>["request"];
type ReopenDecision = "approved" | "rejected";
type ReopenRequestsListQuery = ComponentProps<typeof ReopenRequestsPaging>["listQuery"];

function invalidateReopenQueries(queryClient: QueryClient, trpc: TRPCProxy) {
  invalidateSubmissionDashboard(queryClient, trpc);
  invalidateLeadForm(queryClient, trpc);
  void queryClient
    .invalidateQueries(trpc.admin.listReopenRequests.pathFilter())
    .catch(() => undefined);
  void queryClient
    .invalidateQueries(trpc.admin.pendingReopenCount.pathFilter())
    .catch(() => undefined);
}

function useRespondReopenRequest(onResolved: (id: string) => void) {
  const t = useTranslations("headDashboard");
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  return useMutation(
    trpc.admin.respondReopenRequest.mutationOptions({
      onSuccess: (result, variables) => {
        onResolved(variables.id);
        if (result.staleAutoClosed) {
          toast.info(t("reopen.staleAutoClosed"));
        } else {
          toast.success(
            result.decision === "approved" ? t("reopen.approvedToast") : t("reopen.rejectedToast"),
          );
        }
      },
      onError: (err) => {
        toast.error(mutationErrorMessage(err, t("reopen.processFailed")));
      },
      // Invalidate on settled so stale/race outcomes refresh both the request
      // queue and the report projections that may have changed server-side.
      onSettled: () => {
        invalidateReopenQueries(queryClient, trpc);
      },
    }),
  );
}

interface ReopenRequestListProps {
  readonly requests: readonly DashboardReopenRequest[];
  readonly timeZone: string;
  readonly respondingId: string | null;
  readonly note: string;
  readonly onNoteChange: (note: string) => void;
  readonly onStartRespond: (id: string) => void;
  readonly onCancel: () => void;
  readonly onDecide: (id: string, decision: ReopenDecision) => void;
  readonly isPending: boolean;
  readonly pendingDecision: ReopenDecision | undefined;
}

function ReopenRequestList(props: ReopenRequestListProps) {
  return (
    <ul>
      {props.requests.map((r) => (
        <ReopenRequestRow
          key={r.id}
          request={r}
          timeZone={props.timeZone}
          isResponding={props.respondingId === r.id}
          note={props.note}
          onNoteChange={props.onNoteChange}
          onStartRespond={() => {
            props.onStartRespond(r.id);
          }}
          onCancel={props.onCancel}
          onReject={() => {
            props.onDecide(r.id, "rejected");
          }}
          onApprove={() => {
            props.onDecide(r.id, "approved");
          }}
          isPending={props.isPending}
          pendingDecision={props.pendingDecision}
        />
      ))}
    </ul>
  );
}

function ReopenRequestsIssue({
  error,
  onRetry,
}: {
  readonly error: unknown;
  readonly onRetry: () => void;
}) {
  const t = useTranslations("headDashboard");
  return (
    <div>
      <DashboardPanelIssue
        kind="leads"
        nested
        testId="reopen-requests-error"
        title={t("reopen.unavailableTitle")}
        description={mutationErrorMessage(error, t("reopen.unavailableFallback"))}
        onRetry={onRetry}
      />
    </div>
  );
}

interface ReopenRequestsFailureProps {
  readonly error: unknown;
  readonly refetch: () => Promise<unknown>;
}

function ReopenRequestsFailure(props: ReopenRequestsFailureProps) {
  return (
    <ReopenRequestsIssue
      error={props.error}
      onRetry={() => {
        void props.refetch().catch(() => undefined);
      }}
    />
  );
}

function ReopenRequestsHeader({ countLabel }: { readonly countLabel: string }) {
  const t = useTranslations("headDashboard");
  return (
    <header className="sr-only">
      <h3>{t("reopen.title")}</h3>
      <span>{countLabel}</span>
    </header>
  );
}

function usePendingReopenList() {
  const trpc = useTRPC();
  const listQuery = useInfiniteQuery(
    trpc.admin.listReopenRequests.infiniteQueryOptions(
      { status: "pending" },
      {
        getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
      },
    ),
  );
  useStaleReadRegistration("dashboard.reopenRequests", listQuery);
  return listQuery;
}

function useReopenRequestsCard() {
  const locale = useAppLocale();
  const t = useTranslations("headDashboard");
  const trpc = useTRPC();
  const draft = useKeyedNotes<string>();

  const listQuery = usePendingReopenList();
  const countQuery = useQuery(trpc.admin.pendingReopenCount.queryOptions(undefined));
  const requests = useMemo(
    () => listQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [listQuery.data?.pages],
  );
  // A decided request leaves the queue with its focused button: land on the
  // queue, or on the page when that was the last request.
  const queueRef = useFocusAfterRowRemoved<HTMLElement>(requests.length);
  const respondMut = useRespondReopenRequest(draft.clear);
  const onDecide = (id: string, decision: ReopenDecision) => {
    respondMut.mutate({ id, decision, note: draft.noteFor(id).trim() || undefined });
  };
  const countLabel = pendingCountLabel(countQuery, requests.length, locale);
  const ariaLabel = t("reopen.regionAria");
  return { draft, listQuery, onDecide, queueRef, requests, respondMut, countLabel, ariaLabel };
}

interface ReopenRequestsQueueProps {
  readonly queueRef: RefObject<HTMLElement | null>;
  readonly ariaLabel: string;
  readonly countLabel: string;
  readonly requests: readonly DashboardReopenRequest[];
  readonly timeZone: string;
  readonly draft: KeyedNotes<string>;
  readonly onDecide: (id: string, decision: ReopenDecision) => void;
  readonly isPending: boolean;
  readonly pendingDecision: ReopenDecision | undefined;
  readonly listQuery: ReopenRequestsListQuery;
}

function ReopenRequestsQueue({ queueRef, ...content }: ReopenRequestsQueueProps) {
  return (
    <section
      ref={queueRef}
      id={REOPEN_BLOCK_ID}
      tabIndex={-1}
      className="scroll-mt-4 rounded-[var(--radius-sm)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
      aria-label={content.ariaLabel}
    >
      <ReopenRequestsHeader countLabel={content.countLabel} />
      <ReopenRequestList
        requests={content.requests}
        timeZone={content.timeZone}
        respondingId={content.draft.activeId}
        note={content.draft.note}
        onNoteChange={content.draft.setNote}
        onStartRespond={content.draft.start}
        onCancel={content.draft.cancel}
        onDecide={content.onDecide}
        isPending={content.isPending}
        pendingDecision={content.pendingDecision}
      />
      <ReopenRequestsPaging listQuery={content.listQuery} />
    </section>
  );
}

export function ReopenRequestsCard(props: { readonly timeZone: string }): JSX.Element | null {
  const summary = useReopenRequestsCard();
  if (summary.listQuery.isPending) {
    return <ReopenRequestsLoading />;
  }
  if (summary.listQuery.isError && summary.listQuery.data === undefined) {
    return (
      <ReopenRequestsFailure error={summary.listQuery.error} refetch={summary.listQuery.refetch} />
    );
  }
  // The card is a queue: render nothing when there is nothing to decide.
  if (summary.requests.length === 0) return null;

  return (
    <ReopenRequestsQueue
      queueRef={summary.queueRef}
      ariaLabel={summary.ariaLabel}
      countLabel={summary.countLabel}
      requests={summary.requests}
      timeZone={props.timeZone}
      draft={summary.draft}
      onDecide={summary.onDecide}
      isPending={summary.respondMut.isPending}
      pendingDecision={summary.respondMut.variables?.decision}
      listQuery={summary.listQuery}
    />
  );
}
