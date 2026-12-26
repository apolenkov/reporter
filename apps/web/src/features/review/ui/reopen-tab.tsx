"use client";

import { EmptyState, ErrorState } from "@weeklyreport/ui/components/ui/data/states";
import type { JSX, Ref } from "react";

import { useAppLocale, useTranslations } from "../../../i18n/provider";
import { useFocusAfterRowRemoved } from "../../../shared/hooks/browser/use-focus-after-row-removed";
import { formatClientErrorMessage } from "../../../shared/lib/errors/client-error-reporting";
import {
  useStaleReadRegistration,
  useStaleReadsCovered,
} from "../../../shared/ui/feedback/stale-data/stale-reads-registry";
import type { ReopenDecision } from "../../../shared/ui/forms/reopen-respond-form";
import { TabHeader, TabSearch } from "../../../shared/ui/tabs/tab-header";
import { LoadMoreRequestsButton, ReopenNextPageIssue } from "./reopen-pagination-controls";
import { ReopenRequestCard } from "./reopen-request-card";
import { emptyStateMessage, reopenCountLabel, ReopenFilterBar } from "./reopen-tab-label";
import {
  type ReopenFilterStatus,
  useReopenTabState,
} from "./section-verdict-control/use-reopen-tab-state";

// The respond form is single-open: one `respondingId` serves the whole list
// while each request keeps its own note draft in the tab state.
type ReopenTabState = ReturnType<typeof useReopenTabState>;

// Commands bound to one request row.
function boundRequest(action: (id: string) => void, id: string): () => void {
  return () => {
    action(id);
  };
}

function boundDecision(
  respond: (id: string, decision: ReopenDecision) => void,
  id: string,
  decision: ReopenDecision,
): () => void {
  return () => {
    respond(id, decision);
  };
}

function ReopenRequestList({
  state,
  timeZone,
}: {
  readonly state: ReopenTabState;
  readonly timeZone: string;
}) {
  return (
    <ul className="space-y-3">
      {state.requests.map((r) => (
        <ReopenRequestCard
          key={r.id}
          request={r}
          timeZone={timeZone}
          isResponding={state.respondingId === r.id}
          note={state.note}
          isSaving={state.isSaving}
          pendingDecision={state.pendingDecision}
          onStartRespond={boundRequest(state.startRespond, r.id)}
          onCancelRespond={state.cancelRespond}
          onNoteChange={state.onNoteChange}
          onReject={boundDecision(state.respond, r.id, "rejected")}
          onApprove={boundDecision(state.respond, r.id, "approved")}
        />
      ))}
    </ul>
  );
}

function ReopenTabHeader({ state }: { readonly state: ReopenTabState }) {
  const t = useTranslations("leadRecords");
  const { filter, setFilter, search, setSearch, requests, listQuery } = state;
  const { isPending, hasNextPage } = listQuery;
  return (
    <TabHeader
      title={t("review.reopen.tabTitle")}
      description={t("review.reopen.tabDescription")}
      count={reopenCountLabel({ isPending, hasNextPage, count: requests.length }, t)}
      search={
        <TabSearch
          value={search}
          onChange={setSearch}
          placeholder={t("review.reopen.searchPlaceholder")}
          testId="reopen-search"
        />
      }
      filters={<ReopenFilterBar filter={filter} onChange={setFilter} />}
      filtersActiveCount={
        // The default «Pending» scope already hides decided requests: it counts.
        filter === "all" ? 0 : 1
      }
    />
  );
}

type ReopenListQuery = ReopenTabState["listQuery"];

function ReopenPageFailure({ listQuery }: { readonly listQuery: ReopenListQuery }) {
  const t = useTranslations("leadRecords");
  const locale = useAppLocale();
  return (
    <ReopenNextPageIssue
      focusOnMount={listQuery.isFetchNextPageError}
      errorMessage={formatClientErrorMessage(
        t("review.reopen.someFailed"),
        listQuery.error,
        locale,
      )}
      isRetrying={listQuery.isFetching}
      onRetry={() => {
        if (listQuery.isFetchNextPageError) {
          void listQuery.fetchNextPage({ cancelRefetch: false });
        } else {
          void listQuery.refetch({ cancelRefetch: false });
        }
      }}
    />
  );
}

function ReopenPagination({ listQuery }: { readonly listQuery: ReopenListQuery }) {
  const covered = useStaleReadsCovered();
  // A failure before the first page belongs to `ReopenListState`; once any
  // page has loaded, a failed next page or refresh belongs here — even when
  // no row shows: an empty or searched page must not bury the error in silence.
  // Inside the panel a failed refresh is the panel notice's to report, not the list's.
  if (
    listQuery.isError &&
    listQuery.data !== undefined &&
    (listQuery.isFetchNextPageError || !covered)
  ) {
    return <ReopenPageFailure listQuery={listQuery} />;
  }
  if (listQuery.hasNextPage) {
    return (
      <LoadMoreRequestsButton
        isLoading={listQuery.isFetchingNextPage}
        onLoadMore={() => {
          void listQuery.fetchNextPage({ cancelRefetch: false });
        }}
      />
    );
  }
  return null;
}

function ReopenResults({
  state,
  timeZone,
  resultsRef,
}: {
  readonly state: ReopenTabState;
  readonly timeZone: string;
  readonly resultsRef: Ref<HTMLDivElement>;
}) {
  const t = useTranslations("leadRecords");
  return (
    <div
      ref={resultsRef}
      tabIndex={-1}
      role="region"
      aria-label={t("review.reopen.regionLabel")}
      className="space-y-4 rounded-[var(--radius)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] focus-visible:ring-offset-2"
    >
      <ReopenListState state={state} />

      <ReopenRequestList state={state} timeZone={timeZone} />
    </div>
  );
}

function ReopenListState({ state }: { readonly state: ReopenTabState }) {
  const t = useTranslations("leadRecords");
  const locale = useAppLocale();
  const { filter, search, requests, listQuery } = state;
  return (
    <ReopenListStatus
      isPending={listQuery.isPending}
      errorMessage={
        listQuery.isError && listQuery.data === undefined
          ? formatClientErrorMessage(t("review.reopen.loadFailed"), listQuery.error, locale)
          : null
      }
      isEmpty={requests.length === 0}
      hasSearch={search.trim().length > 0}
      filter={filter}
      onRetry={() => {
        void listQuery.refetch({ cancelRefetch: false });
      }}
    />
  );
}

export function ReopenTab({ timeZone }: { readonly timeZone: string }): JSX.Element {
  const state = useReopenTabState();
  const { requests, respondingId, listQuery } = state;
  useStaleReadRegistration("admin.reopenRequests", listQuery);
  // A decision removes the form (and, under the Pending filter, the row) that
  // held focus. The results region outlives both and holds the empty state once
  // the last row is gone, so it is the stable, visible place to land. The open
  // form counts as one removable row.
  const resultsRef = useFocusAfterRowRemoved<HTMLDivElement>(
    requests.length + (respondingId === null ? 0 : 1),
  );

  return (
    <div className="space-y-4">
      <ReopenTabHeader state={state} />

      <ReopenResults state={state} timeZone={timeZone} resultsRef={resultsRef} />

      <ReopenPagination listQuery={listQuery} />
    </div>
  );
}

function ReopenLoading() {
  const t = useTranslations("leadRecords");
  return (
    <div
      className="rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] p-6 text-sm text-[var(--color-muted-foreground)]"
      role="status"
      aria-busy="true"
      aria-label={t("review.reopen.loadingLabel")}
    >
      {t("review.reopen.loading")}
    </div>
  );
}

// Loading / load-failure / empty placeholders for the request list. Only one can
// apply at a time, so the first match wins and the list below renders alone.
function ReopenListStatus({
  isPending,
  errorMessage,
  isEmpty,
  hasSearch,
  filter,
  onRetry,
}: {
  readonly isPending: boolean;
  readonly errorMessage: string | null;
  readonly isEmpty: boolean;
  readonly hasSearch: boolean;
  readonly filter: ReopenFilterStatus;
  readonly onRetry: () => void;
}) {
  const t = useTranslations("leadRecords");
  if (isPending) return <ReopenLoading />;
  if (errorMessage !== null) {
    return (
      <ErrorState title={errorMessage} retryLabel={t("review.reopen.retry")} onRetry={onRetry} />
    );
  }
  if (!isEmpty) return null;
  return <EmptyState title={emptyStateMessage(hasSearch, filter, t)} />;
}
