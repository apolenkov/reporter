"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { PAUSED_PROGRESS } from "../../../../shared/lib/status/item-progress-presentation";
import { RowChevron } from "../../../../shared/ui/layout/folded-group";
import type { HeadActivityRecords } from "../../model/head-activity-records";
import type { deriveItemStatus } from "../../model/item-status/item-status";
import { RowOrderNumber } from "../status-overview-item-metadata/status-overview-lineage-row/status-overview-lineage-row";

export interface ActivityItemMetaProps {
  readonly item: HeadActivityRecords["currentItems"][number];
  readonly index: number;
  readonly status: ReturnType<typeof deriveItemStatus>;
  readonly statusText: string;
}

export function ActivityItemMeta(props: ActivityItemMetaProps): JSX.Element {
  const t = useTranslations("leadOverview");
  return (
    <>
      <RowOrderNumber
        index={props.index}
        className="select-none text-xs font-semibold leading-none text-[var(--color-muted-foreground)]"
      />
      {props.item.priorityRank != null ? (
        <span>{t("sh.pr", { rank: props.item.priorityRank })}</span>
      ) : null}
      <span className={props.status === "paused" ? PAUSED_PROGRESS.className : undefined}>
        {props.statusText}
      </span>
    </>
  );
}

export interface ActivityDisclosureProps {
  readonly summary: string;
  readonly card: HeadActivityRecords;
  readonly controlsId: string;
  readonly hydrated: boolean;
  readonly expanded: boolean;
  readonly showDetails: boolean;
  readonly onToggle: () => void;
}

export function ActivityDisclosureButton(props: ActivityDisclosureProps): JSX.Element {
  const t = useTranslations("leadOverview");
  return (
    <Button
      type="button"
      variant="bare"
      disabled={!props.hydrated}
      aria-label={t("ac.df", {
        summary: props.summary,
        name: props.card.activityName,
        author: props.card.authorName,
      })}
      aria-expanded={props.showDetails}
      aria-controls={props.controlsId}
      onClick={props.onToggle}
      className="col-start-2 row-span-3 row-start-1 self-center rounded-[var(--radius-sm)] disabled:opacity-100 hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] md:col-start-4 md:row-span-1"
    >
      <RowChevron expanded={props.expanded} />
    </Button>
  );
}
