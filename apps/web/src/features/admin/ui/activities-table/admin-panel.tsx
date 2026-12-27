"use client";

import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import type { AdminSnapshot, AppSettings } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useAppLocale } from "../../../../i18n/provider";
import { OpenSetupStepContext } from "../../../../shared/hooks/query/use-open-setup-step";
import { useQueryErrorHandler } from "../../../../shared/hooks/query/use-query-error-handler";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { openSetupStep, type SetupStep } from "../../../../shared/model/setup-steps";
import { StaleDataNotice } from "../../../../shared/ui/feedback/stale-data/stale-data-notice";
import { staleReads } from "../../../../shared/ui/feedback/stale-data/stale-reads";
import {
  type StaleReadEntry,
  StaleReadsProvider,
  useStaleReadEntries,
} from "../../../../shared/ui/feedback/stale-data/stale-reads-registry";
import { ADMIN_TAB_QUERY_DEPENDENCIES, type AdminTab } from "../../model/admin-tab-dependencies";
import { mapAdminSnapshot } from "../../model/admin-types/admin";
import type { MappedAdminSnapshot } from "../../model/admin-types/admin-types";
import { SetupSteps } from "../setup/setup-steps";
import { AdminHomeActions } from "../users-tab/admin-home-actions";
import { AdminPanelContent } from "./admin-panel-content";

interface AdminPanelProps {
  readonly activeTab: AdminTab;
  readonly productFilter?: string | null;
}

interface RefreshableQuery extends Pick<
  UseQueryResult,
  "data" | "dataUpdatedAt" | "isError" | "isFetching"
> {
  readonly refetch: () => Promise<unknown>;
}

interface PanelDependencies {
  readonly snapshot: boolean;
  readonly settings: boolean;
}

interface PanelQueryLike {
  readonly isError: boolean;
  readonly error: unknown;
  readonly isSuccess: boolean;
}

interface PanelQueryErrorLabels {
  readonly event: string;
  readonly procedure: string;
}

// A failed refresh keeps the tab and what is typed in it; one notice covers the panel
// queries and every nested read reported to the provider (AdminStaleNotice consumers).
function AdminStaleNotice({
  queries,
  reported,
}: {
  readonly queries: readonly RefreshableQuery[];
  readonly reported: readonly StaleReadEntry[];
}) {
  const panelRead = staleReads(queries);
  const entries = panelRead === null ? reported : [panelRead, ...reported];
  if (entries.length === 0) return null;
  return (
    <StaleDataNotice
      updatedAt={Math.min(...entries.map((entry) => entry.updatedAt))}
      retrying={entries.some((entry) => entry.retrying)}
      onRetry={() => {
        for (const entry of entries) entry.retry();
      }}
    />
  );
}

function useAdminPanelQueries(activeTab: AdminTab) {
  const trpc = useTRPC();
  const dependencies = ADMIN_TAB_QUERY_DEPENDENCIES[activeTab];
  const snapshotQuery = useQuery({
    ...trpc.admin.snapshot.queryOptions(),
    enabled: dependencies.snapshot,
  });
  const settingsQuery = useQuery({
    ...trpc.admin.getSettings.queryOptions(),
    enabled: dependencies.settings,
  });
  return { dependencies, snapshotQuery, settingsQuery };
}

function usePanelQueryError(
  enabled: boolean,
  query: PanelQueryLike,
  labels: PanelQueryErrorLabels,
) {
  useQueryErrorHandler(
    {
      isError: enabled && query.isError,
      error: query.error,
      isSuccess: query.isSuccess,
    },
    {
      component: "AdminPanel",
      event: labels.event,
      procedure: labels.procedure,
    },
  );
}

function usePanelQueryErrors(
  dependencies: PanelDependencies,
  snapshotQuery: PanelQueryLike,
  settingsQuery: PanelQueryLike,
) {
  usePanelQueryError(dependencies.snapshot, snapshotQuery, {
    event: "admin.snapshot.load_failed",
    procedure: "admin.snapshot",
  });
  usePanelQueryError(dependencies.settings, settingsQuery, {
    event: "admin.get_settings.load_failed",
    procedure: "admin.getSettings",
  });
}

function staleQueries(
  dependencies: PanelDependencies,
  snapshotQuery: RefreshableQuery,
  settingsQuery: RefreshableQuery,
) {
  return [
    { enabled: dependencies.snapshot, query: snapshotQuery },
    { enabled: dependencies.settings, query: settingsQuery },
  ]
    .filter((entry) => entry.enabled)
    .map((entry) => entry.query);
}

function useAdminPanelModel(activeTab: AdminTab) {
  const locale = useAppLocale();
  const { dependencies, snapshotQuery, settingsQuery } = useAdminPanelQueries(activeTab);
  usePanelQueryErrors(dependencies, snapshotQuery, settingsQuery);
  const data = snapshotQuery.data ? mapAdminSnapshot(snapshotQuery.data, locale) : undefined;
  const openStep = snapshotQuery.data ? openSetupStep(snapshotQuery.data) : null;
  return {
    data,
    settings: settingsQuery.data,
    snapshot: snapshotQuery.data,
    snapshotIsCurrent: !snapshotQuery.isError,
    openStep,
    queries: staleQueries(dependencies, snapshotQuery, settingsQuery),
    snapshotError: dependencies.snapshot && snapshotQuery.isError && !snapshotQuery.data,
    settingsError: dependencies.settings && settingsQuery.isError && !settingsQuery.data,
    retrySnapshot: () => {
      void snapshotQuery.refetch().catch(() => undefined);
    },
    retrySettings: () => {
      void settingsQuery.refetch().catch(() => undefined);
    },
  };
}

interface AdminPanelBodyProps {
  readonly activeTab: AdminTab;
  readonly productFilter: string | null | undefined;
  readonly snapshot: AdminSnapshot | undefined;
  readonly snapshotIsCurrent: boolean;
  readonly settings: AppSettings | undefined;
  readonly data: MappedAdminSnapshot | undefined;
  readonly openStep: SetupStep | null | undefined;
  readonly queries: readonly RefreshableQuery[];
  readonly reported: readonly StaleReadEntry[];
  readonly snapshotError: boolean;
  readonly settingsError: boolean;
  readonly retrySnapshot: () => void;
  readonly retrySettings: () => void;
}

function AdminPanelBody(props: AdminPanelBodyProps) {
  return (
    <div data-testid="admin-panel" className="space-y-4">
      <AdminStaleNotice queries={props.queries} reported={props.reported} />
      {props.snapshot ? <SetupSteps snapshot={props.snapshot} activeTab={props.activeTab} /> : null}
      {props.activeTab === "users" && props.snapshot && (
        <AdminHomeActions snapshot={props.snapshot} snapshotIsCurrent={props.snapshotIsCurrent} />
      )}
      <OpenSetupStepContext value={props.openStep}>
        <AdminPanelContent
          activeTab={props.activeTab}
          productFilter={props.productFilter}
          data={props.data}
          settings={props.settings}
          snapshotError={props.snapshotError}
          settingsError={props.settingsError}
          retrySnapshot={props.retrySnapshot}
          retrySettings={props.retrySettings}
        />
      </OpenSetupStepContext>
    </div>
  );
}

export function AdminPanel({ activeTab, productFilter }: AdminPanelProps): JSX.Element {
  return (
    <StaleReadsProvider>
      <AdminPanelReads activeTab={activeTab} productFilter={productFilter} />
    </StaleReadsProvider>
  );
}

interface AdminPanelReadsProps {
  readonly activeTab: AdminTab;
  readonly productFilter: string | null | undefined;
}

function AdminPanelReads({ activeTab, productFilter }: AdminPanelReadsProps): JSX.Element {
  const model = useAdminPanelModel(activeTab);
  const reported = useStaleReadEntries();
  return (
    <AdminPanelBody
      activeTab={activeTab}
      productFilter={productFilter}
      snapshot={model.snapshot}
      snapshotIsCurrent={model.snapshotIsCurrent}
      settings={model.settings}
      data={model.data}
      openStep={model.openStep}
      queries={model.queries}
      reported={reported}
      snapshotError={model.snapshotError}
      settingsError={model.settingsError}
      retrySnapshot={model.retrySnapshot}
      retrySettings={model.retrySettings}
    />
  );
}
