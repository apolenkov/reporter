"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import Link from "next/link";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";

export function LeadCountBadge({
  groupTotal,
  orgTotal,
  showGroupScope,
}: {
  readonly groupTotal: number;
  readonly orgTotal: number | undefined;
  readonly showGroupScope: boolean;
}): JSX.Element {
  const t = useTranslations("headDashboard");
  const showOrg = showGroupScope ? orgTotal !== undefined && orgTotal !== groupTotal : true;
  const orgCount = orgTotal ?? groupTotal;
  return (
    <span className="inline-block min-w-0 max-w-full rounded-[var(--radius-pill)] bg-[var(--color-muted)] px-2.5 py-0.5 text-compact font-semibold text-[var(--color-muted-foreground)]">
      {showGroupScope ? (
        <span>
          <span>{t("queue.groupCountLabel")}</span>{" "}
          <span className="whitespace-nowrap">
            {t("queue.countReporters", { count: groupTotal })}
          </span>
        </span>
      ) : null}
      {showOrg ? (
        <span>
          {showGroupScope ? " ·\u00A0" : null}
          <span>{t("queue.orgCountLabel")}</span>{" "}
          <span className="whitespace-nowrap">
            {t("queue.countReporters", { count: orgCount })}
          </span>
        </span>
      ) : null}
    </span>
  );
}

export function QueueFilterNotice({
  listed,
  total,
  clearHref,
  onShowAll,
}: {
  readonly listed: number;
  readonly total: number;
  readonly clearHref: string | undefined;
  readonly onShowAll: () => void;
}): JSX.Element {
  const t = useTranslations("headDashboard");
  return (
    <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-compact text-[var(--color-muted-foreground)]">
      <span>{t("queue.filterPending", { listed, total })}</span>
      {clearHref ? (
        <Button asChild variant="outline" size="touch">
          <Link href={clearHref} onClick={onShowAll}>
            {t("queue.showAll")}
          </Link>
        </Button>
      ) : null}
    </div>
  );
}
