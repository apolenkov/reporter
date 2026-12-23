"use client";

import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import type { JSX } from "react";

import { useAppLocale } from "../../../../i18n/provider";
import { OpenSetupStepContext } from "../../../../shared/hooks/query/use-open-setup-step";
import { useQueryErrorHandler } from "../../../../shared/hooks/query/use-query-error-handler";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { openSetupStep } from "../../../../shared/model/setup-steps";
import { StaleDataNotice } from "../../../../shared/ui/feedback/stale-data/stale-data-notice";
import { ADMIN_TAB_QUERY_DEPENDENCIES, type AdminTab } from "../../model/admin-tab-dependencies";
import { mapAdminSnapshot } from "../../model/admin-types/admin";
import { SetupSteps } from "../setup/setup-steps";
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

// A failed refresh keeps the tab and what is typed in it; one notice covers both sources.
function AdminStaleNotice({ queries }: { readonly queries: readonly RefreshableQuery[] }) {
  const stale = queries.filter((query) => query.isError && query.data !== undefined);
  if (stale.length === 0) return null;
  return (
    <StaleDataNotice
      updatedAt={Math.min(...stale.map((query) => query.dataUpdatedAt))}
      retrying={stale.some((query) => query.isFetching)}
      onRetry={() => {
        for (const query of stale) void query.refetch();
      }}
    />
  );
}

export function AdminPanel({ activeTab, productFilter }: AdminPanelProps): JSX.Element {
  const locale = useAppLocale();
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

  useQueryErrorHandler(
    {
      isError: dependencies.snapshot && snapshotQuery.isError,
      error: snapshotQuery.error,
      isSuccess: snapshotQuery.isSuccess,
    },
    {
      component: "AdminPanel",
      event: "admin.snapshot.load_failed",
      procedure: "admin.snapshot",
    },
  );
  useQueryErrorHandler(
    {
      isError: dependencies.settings && settingsQuery.isError,
      error: settingsQuery.error,
      isSuccess: settingsQuery.isSuccess,
    },
    {
      component: "AdminPanel",
      event: "admin.get_settings.load_failed",
      procedure: "admin.getSettings",
    },
  );

  const data = snapshotQuery.data ? mapAdminSnapshot(snapshotQuery.data, locale) : undefined;
  const openStep = snapshotQuery.data ? openSetupStep(snapshotQuery.data) : null;
  return (
    <div data-testid="admin-panel" className="space-y-4">
      <AdminStaleNotice
        queries={[
          ...(dependencies.snapshot ? [snapshotQuery] : []),
          ...(dependencies.settings ? [settingsQuery] : []),
        ]}
      />
      {snapshotQuery.data ? <SetupSteps snapshot={snapshotQuery.data} /> : null}
      <OpenSetupStepContext value={openStep}>
        <AdminPanelContent
          activeTab={activeTab}
          productFilter={productFilter}
          data={data}
          settings={settingsQuery.data}
          snapshotError={dependencies.snapshot && snapshotQuery.isError && !snapshotQuery.data}
          settingsError={dependencies.settings && settingsQuery.isError && !settingsQuery.data}
          retrySnapshot={() => {
            void snapshotQuery.refetch().catch(() => undefined);
          }}
          retrySettings={() => {
            void settingsQuery.refetch().catch(() => undefined);
          }}
        />
      </OpenSetupStepContext>
    </div>
  );
}
