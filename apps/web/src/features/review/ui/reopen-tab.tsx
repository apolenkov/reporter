"use client";

import type { JSX } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../i18n/provider";
import { useFocusAfterRowRemoved } from "../../../shared/hooks/browser/use-focus-after-row-removed";
import { formatClientErrorMessage } from "../../../shared/lib/errors/client-error-reporting";
import type { ReopenDecision } from "../../../shared/ui/forms/reopen-respond-form";
import { TabHeader, TabSearch } from "../../../shared/ui/tabs/tab-header";
import { LoadMoreRequestsButton, ReopenNextPageIssue } from "./reopen-pagination-controls";
import { type ReopenRequest, ReopenRequestCard } from "./reopen-request-card";
import {
  type ReopenFilterStatus,
  useReopenTabState,
} from "./section-verdict-control/use-reopen-tab-state";

const FILTERS: readonly ReopenFilterStatus[] = ["pending", "approved", "rejected", "all"];

const FILTER_LABEL_KEYS = {
  pending: "review.reopen.pending",
  approved: "review.reopen.approved",
  rejected: "review.reopen.rejected",
  all: "review.reopen.all",
} as const;

function ReopenFilterBar({
  filter,
  onChange,
}: {
  readonly filter: ReopenFilterStatus;
  readonly onChange: (next: ReopenFilterStatus) => void;
}) {
  const t = useTranslations("leadRecords");
  const filterLabel = (value: ReopenFilterStatus) => t(FILTER_LABEL_KEYS[value]);
  return (
    <div className="flex flex-wrap gap-1 rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] p-1">
      {FILTERS.map((value) => (
        <button
          key={value}
          type="button"
          onClick={() => onChange(value)}
          className={`rounded-[var(--radius-pill)] px-3 py-1.5 text-compact font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] focus-visible:ring-offset-1 ${
            filter === value
              ? "bg-[var(--color-brand-accent)] text-[var(--color-primary-foreground)]"
              : "text-[var(--color-muted-foreground)] hover:bg-[var(--color-surface-hover)]"
          }`}
          aria-pressed={filter === value}
        >
          {filterLabel(value)}
        </button>
      ))}
    </div>
  );
}

// The respond form is single-open: one `respondingId` and one shared note draft
// serve the whole list, so the draft lives here rather than inside each card.
interface ReopenRequestListProps {
  readonly requests: readonly ReopenRequest[];
  readonly respondingId: string | null;
  readonly note: string;
  readonly isSaving: boolean;
  readonly pendingDecision: ReopenDecision | undefined;
  readonly onNoteChange: (next: string) => void;
  readonly startRespond: (id: string) => void;
  readonly cancelRespond: () => void;
  readonly respond: (id: string, decision: ReopenDecision) => void;
}

function ReopenRequestList(props: ReopenRequestListProps) {
  return (
    <ul className="space-y-3">
      {props.requests.map((r) => (
        <ReopenRequestCard
          key={r.id}
          request={r}
          isResponding={props.respondingId === r.id}
          note={props.note}
          isSaving={props.isSaving}
          pendingDecision={props.pendingDecision}
          onStartRespond={() => props.startRespond(r.id)}
          onCancelRespond={props.cancelRespond}
          onNoteChange={props.onNoteChange}
          onReject={() => props.respond(r.id, "rejected")}
          onApprove={() => props.respond(r.id, "approved")}
        />
      ))}
    </ul>
  );
}

function ReopenTabHeader({
  countLabel,
  filter,
  setFilter,
  search,
  setSearch,
}: {
  readonly countLabel: string;
  readonly filter: ReopenFilterStatus;
  readonly setFilter: (next: ReopenFilterStatus) => void;
  readonly search: string;
  readonly setSearch: (next: string) => void;
}) {
  const t = useTranslations("leadRecords");
  return (
    <TabHeader
      title={t("review.reopen.tabTitle")}
      description={t("review.reopen.tabDescription")}
      count={countLabel}
      search={
        <TabSearch
          value={search}
          onChange={setSearch}
          placeholder={t("review.reopen.searchPlaceholder")}
          testId="reopen-search"
        />
      }
      actions={<ReopenFilterBar filter={filter} onChange={setFilter} />}
    />
  );
}

function reopenCountLabel(
  isPending: boolean,
  hasNextPage: boolean,
  count: number,
  t: AppTranslator<"leadRecords">,
): string {
  if (isPending) return t("review.reopen.countLoading");
  if (hasNextPage) return t("review.reopen.countLoaded", { count });
  return t("review.reopen.countRequests", { count });
}

function ReopenPagination({
  listQuery,
  hasRequests,
}: {
  readonly listQuery: ReturnType<typeof useReopenTabState>["listQuery"];
  readonly hasRequests: boolean;
}) {
  const t = useTranslations("leadRecords");
  const locale = useAppLocale();
  if (listQuery.isError && hasRequests) {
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

export function ReopenTab(): JSX.Element {
  const t = useTranslations("leadRecords");
  const locale = useAppLocale();
  const {
    filter,
    setFilter,
    search,
    setSearch,
    requests,
    listQuery,
    respondingId,
    note,
    isSaving,
    pendingDecision,
    onNoteChange,
    startRespond,
    cancelRespond,
    respond,
  } = useReopenTabState();
  // A decision removes the form (and, under the Pending filter, the row) that
  // held focus. The results region outlives both and holds the empty state once
  // the last row is gone, so it is the stable, visible place to land. The open
  // form counts as one removable row.
  const resultsRef = useFocusAfterRowRemoved<HTMLDivElement>(
    requests.length + (respondingId === null ? 0 : 1),
  );

  return (
    <div className="space-y-4">
      <ReopenTabHeader
        countLabel={reopenCountLabel(
          listQuery.isPending,
          listQuery.hasNextPage,
          requests.length,
          t,
        )}
        filter={filter}
        setFilter={setFilter}
        search={search}
        setSearch={setSearch}
      />

      <div
        ref={resultsRef}
        tabIndex={-1}
        role="region"
        aria-label={t("review.reopen.regionLabel")}
        className="space-y-4 rounded-[var(--radius)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] focus-visible:ring-offset-2"
      >
        <ReopenListStatus
          isPending={listQuery.isPending}
          errorMessage={
            listQuery.isError && requests.length === 0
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

        <ReopenRequestList
          requests={requests}
          respondingId={respondingId}
          note={note}
          isSaving={isSaving}
          pendingDecision={pendingDecision}
          onNoteChange={onNoteChange}
          startRespond={startRespond}
          cancelRespond={cancelRespond}
          respond={respond}
        />
      </div>

      <ReopenPagination listQuery={listQuery} hasRequests={requests.length > 0} />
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
  if (isPending) {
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
  if (errorMessage !== null) {
    return (
      <div
        role="alert"
        className="rounded-[var(--radius)] border border-[var(--color-destructive)] bg-[var(--color-status-blocked-bg)] p-4 text-sm text-[var(--color-destructive)]"
      >
        <p>{errorMessage}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 rounded-[var(--radius-pill)] border border-current px-3 py-1.5 text-compact font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] focus-visible:ring-offset-2"
        >
          {t("review.reopen.retry")}
        </button>
      </div>
    );
  }
  if (!isEmpty) return null;
  return (
    <div className="rounded-[var(--radius)] border border-dashed border-[var(--color-border)] bg-[var(--color-surface-empty)] p-8 text-center text-sm text-[var(--color-muted-foreground)]">
      {emptyStateMessage(hasSearch, filter, t)}
    </div>
  );
}

function emptyStateMessage(
  hasSearch: boolean,
  filter: ReopenFilterStatus,
  t: AppTranslator<"leadRecords">,
): string {
  if (hasSearch) return t("review.reopen.emptySearch");
  return filter === "pending" ? t("review.reopen.emptyPending") : t("review.reopen.emptyOther");
}
