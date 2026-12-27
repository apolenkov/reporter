"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import Link from "next/link";
import { type JSX, useEffect, useRef } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { ToggleLabel } from "../../../../shared/ui/layout/toggle-label";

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
  readonly onFilter?: (() => void) | undefined;
}

function QueueFilterLink({ awaitingOnly, clearHref, onFilter }: QueueFilterNoticeProps) {
  const t = useTranslations("headDashboard");
  if (!clearHref) return null;
  return (
    <Button asChild variant="outline" size="touch">
      <Link href={clearHref} scroll={false} onNavigate={() => onFilter?.()}>
        <ToggleLabel active={awaitingOnly} on={t("queue.showAll")} off={t("queue.showPending")} />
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
    <div className="mt-2 flex min-w-0 flex-wrap items-start gap-x-2 gap-y-2 text-compact text-[var(--color-muted-foreground)]">
      <QueueFilterLink {...props} />
      {props.awaitingOnly ? <QueueFilterLabel {...props} /> : null}
    </div>
  );
}

function useQueueRequest() {
  const requestedRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    const cancel = () => {
      requestedRef.current = undefined;
    };
    window.addEventListener("focusin", cancel);
    window.addEventListener("popstate", cancel);
    return () => {
      window.removeEventListener("focusin", cancel);
      window.removeEventListener("popstate", cancel);
    };
  }, []);
  return requestedRef;
}

// Only the submissions tile requests this jump. History and the queue's
// own switch can restore the same URL without moving the reader.
export function usePendingQueueFocus(
  awaitingOnly: boolean,
  reportId: string | undefined,
  ready: boolean,
): () => void {
  const requestedRef = useQueueRequest();
  useEffect(() => {
    if (!awaitingOnly || requestedRef.current !== reportId) requestedRef.current = undefined;
  }, [awaitingOnly, reportId, requestedRef]);
  useEffect(() => {
    if (!awaitingOnly || !ready || !requestedRef.current) return;
    const target = document.getElementById("lead-summary-heading");
    if (!target) return;
    requestedRef.current = undefined;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "start", behavior: "auto" });
  }, [awaitingOnly, ready, requestedRef]);
  return () => {
    requestedRef.current = awaitingOnly ? undefined : reportId;
  };
}
