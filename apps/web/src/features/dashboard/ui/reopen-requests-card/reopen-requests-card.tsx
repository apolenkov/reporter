"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { type ComponentProps, type JSX, useMemo } from "react";
import { toast } from "sonner";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { useFocusAfterRowRemoved } from "../../../../shared/hooks/browser/use-focus-after-row-removed";
import { useKeyedNotes } from "../../../../shared/hooks/drafts/use-keyed-notes";
import { mutationErrorMessage } from "../../../../shared/lib/errors/mutation-error-message";
import {
  invalidateLeadForm,
  invalidateSubmissionDashboard,
} from "../../../../shared/lib/query/cache-keys";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { DashboardPanelIssue } from "../dashboard-panel-state";
import { ReopenRequestRow } from "../dashboard-source-slot/reopen-request-row";
import {
  pendingCountLabel,
  ReopenRequestsLoading,
  ReopenRequestsPaging,
} from "./reopen-requests-paging";

type DashboardReopenRequest = ComponentProps<typeof ReopenRequestRow>["request"];
type ReopenDecision = "approved" | "rejected";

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
        invalidateSubmissionDashboard(queryClient, trpc);
        invalidateLeadForm(queryClient, trpc);
        void queryClient
          .invalidateQueries(trpc.admin.listReopenRequests.pathFilter())
          .catch(() => undefined);
        void queryClient
          .invalidateQueries(trpc.admin.pendingReopenCount.pathFilter())
          .catch(() => undefined);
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

function ReopenRequestList({
  requests,
  timeZone,
  respondingId,
  note,
  onNoteChange,
  onStartRespond,
  onCancel,
  onDecide,
  isPending,
  pendingDecision,
}: ReopenRequestListProps) {
  return (
    <ul className="space-y-3">
      {requests.map((r) => (
        <ReopenRequestRow
          key={r.id}
          request={r}
          timeZone={timeZone}
          isResponding={respondingId === r.id}
          note={note}
          onNoteChange={onNoteChange}
          onStartRespond={() => onStartRespond(r.id)}
          onCancel={onCancel}
          onReject={() => onDecide(r.id, "rejected")}
          onApprove={() => onDecide(r.id, "approved")}
          isPending={isPending}
          pendingDecision={pendingDecision}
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
        testId="reopen-requests-error"
        title={t("reopen.unavailableTitle")}
        description={mutationErrorMessage(error, t("reopen.unavailableFallback"))}
        onRetry={onRetry}
      />
    </div>
  );
}

function ReopenRequestsHeader({ countLabel }: { readonly countLabel: string }) {
  const t = useTranslations("headDashboard");
  return (
    <header className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <h2 className="text-base font-semibold text-[var(--color-foreground)]">
        {t("reopen.title")}
      </h2>
      <Badge tone="atRisk" className="px-2 font-bold">
        {countLabel}
      </Badge>
    </header>
  );
}

export function ReopenRequestsCard({
  timeZone,
}: {
  readonly timeZone: string;
}): JSX.Element | null {
  const locale = useAppLocale();
  const t = useTranslations("headDashboard");
  const trpc = useTRPC();
  const draft = useKeyedNotes<string>();

  const listQuery = useInfiniteQuery(
    trpc.admin.listReopenRequests.infiniteQueryOptions(
      { status: "pending" },
      {
        getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
      },
    ),
  );
  const countQuery = useQuery(trpc.admin.pendingReopenCount.queryOptions(undefined));
  const requests = useMemo(
    () => listQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [listQuery.data?.pages],
  );
  // A decided request leaves the queue with its focused button: land on the
  // queue, or on the page when that was the last request.
  const queueRef = useFocusAfterRowRemoved<HTMLElement>(requests.length);
  const respondMut = useRespondReopenRequest((id) => draft.clear(id));

  if (listQuery.isPending) {
    return <ReopenRequestsLoading />;
  }

  if (listQuery.isError && requests.length === 0) {
    return (
      <ReopenRequestsIssue
        error={listQuery.error}
        onRetry={() => {
          void listQuery.refetch().catch(() => undefined);
        }}
      />
    );
  }

  // The card is a queue: render nothing when there is nothing to decide.
  if (requests.length === 0) return null;

  return (
    <section
      ref={queueRef}
      tabIndex={-1}
      className="rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] p-4 shadow-[var(--shadow-card-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
      aria-label={t("reopen.regionAria")}
    >
      <ReopenRequestsHeader countLabel={pendingCountLabel(countQuery, requests.length, locale)} />

      <ReopenRequestList
        requests={requests}
        timeZone={timeZone}
        respondingId={draft.activeId}
        note={draft.note}
        onNoteChange={draft.setNote}
        onStartRespond={draft.start}
        onCancel={draft.cancel}
        onDecide={(id, decision) =>
          respondMut.mutate({ id, decision, note: draft.noteFor(id).trim() || undefined })
        }
        isPending={respondMut.isPending}
        pendingDecision={respondMut.variables?.decision}
      />

      <ReopenRequestsPaging listQuery={listQuery} />
    </section>
  );
}
