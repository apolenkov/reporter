"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import Link from "next/link";
import { type JSX, useEffect, useRef } from "react";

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

// An applied filter is always named and clearable, even if a data source fails;
// only the offer to apply it waits for the queue.
function filterNoticeHidden({ awaitingOnly, loaded, total, clearHref }: QueueFilterNoticeProps) {
  if (loaded && total === 0) return true;
  return !awaitingOnly && (!loaded || !clearHref);
}

// Before every source arrives the rows can be partial, so no number is claimed.
function QueueFilterLabel({ loaded, listed, total }: QueueFilterNoticeProps) {
  const t = useTranslations("headDashboard");
  return (
    <span>
      {loaded ? t("queue.filterPending", { listed, total }) : t("queue.filterPendingUncounted")}
    </span>
  );
}

export function QueueFilterNotice(props: QueueFilterNoticeProps): JSX.Element | null {
  if (filterNoticeHidden(props)) return null;
  return (
    <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-2 text-compact text-[var(--color-muted-foreground)]">
      {props.awaitingOnly ? <QueueFilterLabel {...props} /> : null}
      <QueueFilterLink {...props} />
    </div>
  );
}

// Only a transition into the filtered view requests focus. A delayed queue
// render completes that same request without stealing focus on every refresh.
export function usePendingQueueFocus(awaitingOnly: boolean, ready: boolean): void {
  const previous = useRef(awaitingOnly);
  const requested = useRef(false);
  useEffect(() => {
    if (previous.current !== awaitingOnly) requested.current = awaitingOnly;
    previous.current = awaitingOnly;
    if (!requested.current || !ready) return;
    const target = document.getElementById("lead-summary-heading");
    if (!target) return;
    requested.current = false;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "start", behavior: "auto" });
  }, [awaitingOnly, ready]);
}
