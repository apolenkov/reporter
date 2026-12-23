"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { shortNameFromName } from "@weeklyreport/shared";
import { Undo2 } from "lucide-react";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { KpiTile } from "./kpi-tile";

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
  const count = countQuery.data?.count;
  const first = listQuery.data?.pages[0]?.items[0];
  const note = useRequestNote(
    count ?? 0,
    first ? shortNameFromName(first.requestedBy.name) : undefined,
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
      value={count}
      word={t("kpi.returnWord", { count })}
      note={note}
      tone="return"
      icon={<Undo2 aria-hidden="true" className="size-7 shrink-0" />}
      href={`#${REOPEN_BLOCK_ID}`}
    />
  );
}
