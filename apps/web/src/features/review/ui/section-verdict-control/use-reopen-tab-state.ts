import {
  type InfiniteData,
  type QueryClient,
  useInfiniteQuery,
  type UseInfiniteQueryResult,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import type { ReopenRequestStatusFilter } from "@weeklyreport/shared";
import { useMemo } from "react";
import { toast } from "sonner";

import { useTranslations } from "../../../../i18n/provider";
import { useKeyedNotes } from "../../../../shared/hooks/drafts/use-keyed-notes";
import { useQueryErrorHandler } from "../../../../shared/hooks/query/use-query-error-handler";
import { mutationErrorMessage } from "../../../../shared/lib/errors/mutation-error-message";
import { useUrlFilters } from "../../../../shared/lib/navigation/use-url-filters";
import {
  invalidateLeadForm,
  invalidateSubmissionDashboard,
} from "../../../../shared/lib/query/cache-keys";
import type {
  TRPCProcedureOutput,
  TRPCProxy,
  TRPCQueryResult,
} from "../../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import type { ReopenDecision } from "../../../../shared/ui/forms/reopen-respond-form";
import type { ReopenRequest } from "../reopen-request-card";

export type ReopenFilterStatus = ReopenRequestStatusFilter;
const MAX_REOPEN_SEARCH_LENGTH = 500;
const REOPEN_FILTER_VALUES: readonly ReopenFilterStatus[] = [
  "pending",
  "approved",
  "rejected",
  "all",
];
const REOPEN_URL_FIELDS = [
  {
    name: "filter",
    param: "reopenFilter",
    fallback: "pending",
    allowedValues: REOPEN_FILTER_VALUES,
  },
  { name: "search", param: "reopenSearch", fallback: "" },
] as const;

function reopenFilterFrom(value: string): ReopenFilterStatus {
  return REOPEN_FILTER_VALUES.find((candidate) => candidate === value) ?? "pending";
}

type ReopenListProcedure = TRPCProxy["admin"]["listReopenRequests"];
type ReopenListQuery = UseInfiniteQueryResult<
  InfiniteData<TRPCProcedureOutput<ReopenListProcedure>>,
  TRPCQueryResult<ReopenListProcedure>["error"]
>;

interface ReopenTabState {
  readonly filter: ReopenFilterStatus;
  readonly setFilter: (next: ReopenFilterStatus) => void;
  readonly search: string;
  readonly setSearch: (next: string) => void;
  readonly requests: readonly ReopenRequest[];
  readonly listQuery: ReopenListQuery;
  readonly respondingId: string | null;
  readonly note: string;
  readonly onNoteChange: (note: string) => void;
  readonly isSaving: boolean;
  readonly pendingDecision: ReopenDecision | undefined;
  readonly startRespond: (id: string) => void;
  readonly cancelRespond: () => void;
  readonly respond: (id: string, decision: ReopenDecision) => void;
}

function listInput(filter: ReopenFilterStatus, search: string) {
  const normalizedSearch = search.trim();
  return {
    status: filter,
    ...(normalizedSearch ? { search: normalizedSearch } : {}),
  };
}

function refreshReopenRequests(queryClient: QueryClient, trpc: TRPCProxy): void {
  void Promise.all([
    queryClient.invalidateQueries(trpc.admin.listReopenRequests.pathFilter()),
    queryClient.invalidateQueries(trpc.admin.pendingReopenCount.pathFilter()),
  ]).catch(() => undefined);
}

function useRespondReopenMutation(onResponded: (id: string) => void) {
  const t = useTranslations("leadErrors");
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  return useMutation(
    trpc.admin.respondReopenRequest.mutationOptions({
      onSuccess: ({ decision }, variables) => {
        toast.success(decision === "approved" ? t("reopen.approved") : t("reopen.rejected"));
        onResponded(variables.id);
      },
      onError: (err: unknown) => {
        toast.error(mutationErrorMessage(err, t("reopen.failed")));
      },
      onSettled: () => {
        refreshReopenRequests(queryClient, trpc);
        invalidateSubmissionDashboard(queryClient, trpc);
        invalidateLeadForm(queryClient, trpc);
      },
    }),
  );
}

type ReopenUrlState = Pick<ReopenTabState, "filter" | "setFilter" | "search" | "setSearch">;

function useReopenUrlFilters(): ReopenUrlState {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const url = useUrlFilters(REOPEN_URL_FIELDS);
  const filter = reopenFilterFrom(url.values.filter);
  const search = url.values.search;
  // A list cached for the next filter would show before its fresh answer.
  const dropCachedList = (status: ReopenFilterStatus, term: string) => {
    queryClient.removeQueries(
      trpc.admin.listReopenRequests.infiniteQueryFilter(listInput(status, term), { exact: true }),
    );
  };
  return {
    filter,
    setFilter: (next: ReopenFilterStatus) => {
      if (next === filter) return;
      dropCachedList(next, search);
      url.setFilter("filter", next);
    },
    search,
    setSearch: (next: string) => {
      const capped = next.slice(0, MAX_REOPEN_SEARCH_LENGTH);
      if (capped === search) return;
      if (capped.trim() !== search.trim()) dropCachedList(filter, capped);
      url.setFilter("search", capped);
    },
  };
}

function useReopenList(filter: ReopenFilterStatus, search: string) {
  const trpc = useTRPC();
  const listQuery = useInfiniteQuery(
    trpc.admin.listReopenRequests.infiniteQueryOptions(listInput(filter, search), {
      getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    }),
  );
  useQueryErrorHandler(listQuery, {
    event: "admin.reopen_requests.list_failed",
    component: "ReopenTab",
    procedure: "admin.listReopenRequests",
    context: { status: filter, search: search.trim() || null },
  });
  const requests = useMemo(
    () => listQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [listQuery.data?.pages],
  );
  return { listQuery, requests };
}

export function useReopenTabState(): ReopenTabState {
  const { filter, setFilter, search, setSearch } = useReopenUrlFilters();
  const draft = useKeyedNotes<string>();
  const { listQuery, requests } = useReopenList(filter, search);
  const respondMut = useRespondReopenMutation((id) => {
    draft.clear(id);
  });

  return {
    filter,
    setFilter,
    search,
    setSearch,
    requests,
    listQuery,
    respondingId: draft.activeId,
    note: draft.note,
    onNoteChange: draft.setNote,
    isSaving: respondMut.isPending,
    pendingDecision: respondMut.variables?.decision,
    startRespond: draft.start,
    cancelRespond: draft.cancel,
    respond: (id: string, decision: ReopenDecision) => {
      const note = draft.noteFor(id).trim();
      respondMut.mutate({ id, decision, note: note || undefined });
    },
  };
}
