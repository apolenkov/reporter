"use client";

import { COMPILED_HISTORY_LIMIT, type Role } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { EmptyState, ErrorState } from "@weeklyreport/ui/components/ui/data/states";
import Link from "next/link";
import { type JSX, type ReactNode, useContext, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { SessionContext } from "../../../../shared/lib/auth/session-provider";
import { OpenSetupStepLink } from "../../../../shared/ui/feedback/admin-states/open-setup-step-link";
import { StaleDataNotice } from "../../../../shared/ui/feedback/stale-data/stale-data-notice";
import {
  HEAD_REPORT_ROUTE,
  LEAD_REPORT_ROUTE,
} from "../../../../shared/ui/navigation/nav-links/nav-links";
import type { HistoryEntry } from "../../../report-sections";
import type { HistoryView } from "../../model/use-lead-form-fill-from/use-report-history-data";
import { LeadHistoryList } from "../fill-from-button/lead-history-list";
import { LeadHistorySidebar } from "../fill-from-button/lead-history-sidebar";
import { LeadHistorySkeleton } from "../lead-history-skeleton/lead-history-skeleton";

const HISTORY_INITIAL_VISIBLE = 10;

// A Head and a lead fill the history themselves; the others wait for the Head.
const EMPTY_HISTORY_HINT = {
  admin: "history.emptyWait",
  head: "history.emptyWaitHead",
  lead: "history.emptyWaitLead",
  viewer: "history.emptyWait",
} as const satisfies Readonly<Record<Role, string>>;
const REPORT_TO_FILL: Readonly<Partial<Record<Role, string>>> = {
  head: HEAD_REPORT_ROUTE,
  lead: LEAD_REPORT_ROUTE,
};

interface HistoryPanelProps {
  readonly entries: readonly HistoryEntry[];
  readonly streak: number;
  readonly includeArchive: boolean;
  readonly isLoading: boolean;
  readonly failure: HistoryView["failure"];
  readonly summaryTitle: string;
  readonly isLead: boolean;
  readonly truncated: boolean;
}

function CurrentReportLink({ href }: { readonly href: string }) {
  const t = useTranslations("site");
  return (
    <Button asChild size="touch">
      <Link href={href}>{t("states.currentReport")}</Link>
    </Button>
  );
}

function emptyHistoryAction(role: Role): JSX.Element | undefined {
  if (role === "admin") return <OpenSetupStepLink />;
  const href = REPORT_TO_FILL[role];
  return href ? <CurrentReportLink href={href} /> : undefined;
}

function HistoryEmptyState({ includeArchive }: { readonly includeArchive: boolean }) {
  const t = useTranslations("periodActions");
  const role = useContext(SessionContext)?.user?.role ?? "viewer";
  return (
    <EmptyState
      data-testid="history-empty-state"
      className="flex-1 justify-center"
      title={includeArchive ? t("history.emptyArchive") : t("history.emptyCurrent")}
      description={t(EMPTY_HISTORY_HINT[role])}
      action={emptyHistoryAction(role)}
    />
  );
}

function HistoryFailureNotice({
  failure,
  hasEntries,
}: {
  readonly failure: NonNullable<HistoryView["failure"]>;
  readonly hasEntries: boolean;
}) {
  const t = useTranslations("periodActions");
  if (failure.staleSince !== null) {
    return (
      <StaleDataNotice
        updatedAt={failure.staleSince}
        retrying={failure.isRetrying}
        onRetry={failure.retry}
      />
    );
  }
  return (
    <ErrorState
      title={hasEntries ? t("history.partialLoadError") : t("history.loadError")}
      retrying={failure.isRetrying}
      retryLabel={failure.isRetrying ? t("history.retrying") : t("history.retry")}
      onRetry={failure.retry}
    />
  );
}

function ShowAllButton({
  total,
  onClick,
}: {
  readonly total: number;
  readonly onClick: () => void;
}) {
  const t = useTranslations("periodActions");
  return (
    <div className="flex items-center justify-center">
      <Button
        type="button"
        variant="outline"
        size="touch"
        onClick={onClick}
        aria-label={t("history.showAllAria", { total })}
      >
        {t("history.showAll", { total })}
      </Button>
    </div>
  );
}

interface HistoryListColumnProps {
  readonly entries: readonly HistoryEntry[];
  readonly visibleEntries: readonly HistoryEntry[];
  readonly includeArchive: boolean;
  readonly hasMore: boolean;
  readonly onShowAll: () => void;
}

function HistoryListColumn(props: HistoryListColumnProps) {
  return (
    <div data-testid="history-panel-list" className="flex min-h-0 flex-col gap-6">
      {props.entries.length > 0 ? (
        <LeadHistoryList entries={props.visibleEntries} />
      ) : (
        <HistoryEmptyState includeArchive={props.includeArchive} />
      )}
      {props.hasMore ? (
        <ShowAllButton total={props.entries.length} onClick={props.onShowAll} />
      ) : null}
    </div>
  );
}

interface HistoryAsideColumnProps {
  readonly entries: readonly HistoryEntry[];
  readonly streak: number;
  readonly summaryTitle: string;
  readonly isLead: boolean;
}

function HistoryAsideColumn(props: HistoryAsideColumnProps) {
  return (
    <div className="space-y-4">
      <LeadHistorySidebar
        entries={props.entries}
        streak={props.streak}
        summaryTitle={props.summaryTitle}
        showStatus
        viewerMode={!props.isLead}
      />
    </div>
  );
}

interface HistoryPanelGridProps {
  readonly errorNotice: ReactNode;
  readonly entries: readonly HistoryEntry[];
  readonly visibleEntries: readonly HistoryEntry[];
  readonly streak: number;
  readonly includeArchive: boolean;
  readonly summaryTitle: string;
  readonly isLead: boolean;
  readonly hasMore: boolean;
  readonly truncatedLabel: string | null;
  readonly onShowAll: () => void;
}

function HistoryPanelGrid(props: HistoryPanelGridProps) {
  return (
    <div className="space-y-4">
      {props.errorNotice}
      {props.truncatedLabel === null ? null : (
        <p role="status" className="min-w-0 text-sm text-[var(--color-muted-foreground)]">
          {props.truncatedLabel}
        </p>
      )}
      <div
        data-testid="history-panel-grid"
        className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-[minmax(0,1fr)_17.5rem]"
      >
        <HistoryListColumn
          entries={props.entries}
          visibleEntries={props.visibleEntries}
          includeArchive={props.includeArchive}
          hasMore={props.hasMore}
          onShowAll={props.onShowAll}
        />
        <HistoryAsideColumn
          entries={props.entries}
          streak={props.streak}
          summaryTitle={props.summaryTitle}
          isLead={props.isLead}
        />
      </div>
    </div>
  );
}

function collapsedHistoryEntries(entries: readonly HistoryEntry[]) {
  return entries.slice(0, HISTORY_INITIAL_VISIBLE);
}

function hasMoreHistory(entries: readonly HistoryEntry[], showAll: boolean) {
  return entries.length > HISTORY_INITIAL_VISIBLE && !showAll;
}

function isStandaloneFailure(failure: HistoryView["failure"], entries: readonly HistoryEntry[]) {
  return failure?.staleSince === null && entries.length === 0;
}

// "Show all" is paired with its archive scope. Switching scope collapses the
// list; switching back restores that scope's expansion without a reset effect.
// Nothing loaded: the error stands alone. A loaded empty list stays under its notice.
export function HistoryPanel(props: HistoryPanelProps): JSX.Element | null {
  const t = useTranslations("periodActions");
  const [showAllScope, setShowAllScope] = useState<boolean | null>(null);
  const showAll = showAllScope === props.includeArchive;
  const visibleEntries = showAll ? props.entries : collapsedHistoryEntries(props.entries);
  const hasMore = hasMoreHistory(props.entries, showAll);
  if (props.isLoading) return <LeadHistorySkeleton />;
  const errorNotice = props.failure ? (
    <HistoryFailureNotice failure={props.failure} hasEntries={props.entries.length > 0} />
  ) : null;
  if (isStandaloneFailure(props.failure, props.entries)) return errorNotice;
  return (
    <HistoryPanelGrid
      errorNotice={errorNotice}
      entries={props.entries}
      visibleEntries={visibleEntries}
      streak={props.streak}
      summaryTitle={props.summaryTitle}
      isLead={props.isLead}
      includeArchive={props.includeArchive}
      hasMore={hasMore}
      truncatedLabel={
        props.truncated ? t("history.truncated", { limit: COMPILED_HISTORY_LIMIT }) : null
      }
      onShowAll={() => {
        setShowAllScope(props.includeArchive);
      }}
    />
  );
}
