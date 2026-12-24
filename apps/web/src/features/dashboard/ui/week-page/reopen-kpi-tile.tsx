"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { shortNameFromName } from "@weeklyreport/shared";
import { Undo2 } from "lucide-react";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { KpiTile } from "./kpi-tile";
import { unbrokenName } from "./unbroken-name";

/** The block of return requests inside the urgent card. */
export const REOPEN_BLOCK_ID = "reopen-requests-block";

function useRequestNote(count: number, name: string | undefined): string {
  const t = useTranslations("headDashboard");
  if (name === undefined) return t("kpi.requests");
  return count === 1
    ? t("kpi.requestedBy", { name })
    : t("kpi.requestedByMore", { name, count: count - 1 });
}

export function ReopenKpiTile(): JSX.Element {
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
  const note = useRequestNote(
    count ?? 0,
    first && !partial ? unbrokenName(shortNameFromName(first.requestedBy.name)) : undefined,
  );

  if (count === undefined || count === 0) {
    return (
      <KpiTile
        value={count ?? "—"}
        word={t("kpi.returnWord", { count: count ?? 0 })}
        note={count === 0 ? t("kpi.noRequests") : t("kpi.requests")}
        tone="calm"
      />
    );
  }
  return (
    <KpiTile
      value={partial ? `${count}+` : count}
      word={t("kpi.returnWord", { count })}
      note={note}
      tone="return"
      icon={<Undo2 aria-hidden="true" className="size-7 shrink-0" />}
      // Without the rows there is no block to lead to.
      href={first ? `#${REOPEN_BLOCK_ID}` : undefined}
    />
  );
}
