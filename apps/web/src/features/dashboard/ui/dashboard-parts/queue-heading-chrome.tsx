"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import Link from "next/link";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";

function OrgCount({
  orgCount,
  showGroupScope,
}: {
  readonly orgCount: number;
  readonly showGroupScope: boolean;
}) {
  const t = useTranslations("headDashboard");
  return (
    <span>
      {showGroupScope ? "; " : null}
      <span>{t("queue.orgCountLabel")}</span>{" "}
      <span className="whitespace-nowrap">
        {showGroupScope ? orgCount : t("queue.countReporters", { count: orgCount })}
      </span>
    </span>
  );
}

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
  return (
    <span className="inline-block min-w-0 max-w-full text-compact text-[var(--color-muted-foreground)]">
      {showGroupScope ? (
        <span>
          <span>{t("queue.groupCountLabel")}</span>{" "}
          <span className="whitespace-nowrap">
            {t("queue.countReporters", { count: groupTotal })}
          </span>
        </span>
      ) : null}
      {showOrg ? (
        <OrgCount orgCount={orgTotal ?? groupTotal} showGroupScope={showGroupScope} />
      ) : null}
    </span>
  );
}

interface QueueFilterNoticeProps {
  readonly awaitingOnly: boolean;
  readonly loaded: boolean;
  readonly listed: number;
  readonly total: number;
  readonly clearHref: string | undefined;
  readonly onShowAll: () => void;
}

function QueueFilterText({ awaitingOnly, listed, total }: QueueFilterNoticeProps) {
  const t = useTranslations("headDashboard");
  return (
    <span>
      {awaitingOnly ? t("queue.filterPending", { listed, total }) : t("queue.filterAll", { total })}
    </span>
  );
}

function QueueFilterLink({ awaitingOnly, clearHref, onShowAll }: QueueFilterNoticeProps) {
  const t = useTranslations("headDashboard");
  if (!clearHref) return null;
  return (
    <Button asChild variant="outline" size="touch">
      <Link href={clearHref} scroll={false} onClick={onShowAll}>
        {t(awaitingOnly ? "queue.showAll" : "queue.showPending")}
      </Link>
    </Button>
  );
}

export function QueueFilterNotice(props: QueueFilterNoticeProps): JSX.Element | null {
  if (!props.loaded || props.total === 0) return null;
  if (!props.awaitingOnly && !props.clearHref) return null;
  return (
    <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-compact text-[var(--color-muted-foreground)]">
      <QueueFilterText {...props} />
      <QueueFilterLink {...props} />
    </div>
  );
}
