"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { shortNameFromName } from "@weeklyreport/shared";
import { Undo2 } from "lucide-react";
import type { JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { REOPEN_BLOCK_ID } from "../../../../shared/lib/navigation/dashboard-view-state";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { KpiTile } from "./kpi-tile";
import { unbrokenName } from "./unbroken-name";

function useRequestNote(count: number, name: string | undefined) {
  const t = useTranslations("headDashboard");
  if (name === undefined) return t("kpi.requests");
  return count === 1
    ? t("kpi.requestedBy", { name })
    : t("kpi.requestedByMore", { name, count: count - 1 });
}

function requesterName(
  first: { readonly requestedBy: { readonly name: string } } | undefined,
  partial: boolean,
) {
  if (partial || !first) return undefined;
  return unbrokenName(shortNameFromName(first.requestedBy.name));
}

function useReopenKpiData() {
  const t = useTranslations("headDashboard");
  const trpc = useTRPC();
  const countQuery = useQuery(trpc.admin.pendingReopenCount.queryOptions(undefined));
  const listQuery = useInfiniteQuery(
    trpc.admin.listReopenRequests.infiniteQueryOptions(
      { status: "pending" },
      { getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined },
    ),
  );
  const loaded = listQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const first = loaded[0];
  // The loaded rows stand in for a count that did not arrive.
  const count = countQuery.data?.count ?? (listQuery.data ? loaded.length : undefined);
  const partial = countQuery.data === undefined && listQuery.hasNextPage;
  const note = useRequestNote(count ?? 0, requesterName(first, partial));
  return { t, count, partial, first, note };
}

function calmValue(count: number | undefined) {
  return count ?? "—";
}

function calmNote(count: number | undefined, t: AppTranslator<"headDashboard">) {
  return count === 0 ? t("kpi.noRequests") : t("kpi.requests");
}

function returnValue(count: number, partial: boolean) {
  return partial ? `${count}+` : count;
}

export function ReopenKpiTile(): JSX.Element {
  const { t, count, partial, first, note } = useReopenKpiData();
  if (count === undefined || count === 0) {
    return (
      <KpiTile
        value={calmValue(count)}
        word={t("kpi.returnWord", { count: count ?? 0 })}
        note={calmNote(count, t)}
        tone="calm"
      />
    );
  }
  return (
    <KpiTile
      value={returnValue(count, partial)}
      word={t("kpi.returnWord", { count })}
      note={note}
      tone="return"
      icon={<Undo2 aria-hidden="true" className="size-7 shrink-0" />}
      // Without the rows there is no block to lead to.
      href={first ? `#${REOPEN_BLOCK_ID}` : undefined}
    />
  );
}
