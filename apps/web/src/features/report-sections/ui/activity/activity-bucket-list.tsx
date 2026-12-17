"use client";

import type { JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { ACTIVITY_BUCKET_ORDER, type ActivityBucket } from "../../model/activity/activity-buckets";
import type { UnifiedActivityEntry } from "../../model/activity/unified-activity-entry";
import type { RiskEntry } from "../../model/status-overview-next-step/types";
import { ItemCard } from "../item-card-status-icons/item-card";

interface BucketCardProps {
  readonly risks?: readonly RiskEntry[] | undefined;
  readonly readOnly: boolean;
  readonly publishedLockedIds?: ReadonlySet<string> | undefined;
  readonly onEdit: (entry: UnifiedActivityEntry) => void;
  readonly onDelete: (entry: UnifiedActivityEntry) => void;
  readonly onMarkComplete?: ((id: string) => void) | undefined;
  readonly onMoveToNextWeek?: ((id: string) => void) | undefined;
}

export function EmptyActivityPlaceholder({
  readOnly = false,
}: {
  readonly readOnly?: boolean;
}): JSX.Element {
  const t = useTranslations("leadOverview");
  return (
    <div className="rounded-lg border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface-empty)] p-6 text-center text-sm text-[var(--color-muted-foreground)]">
      {readOnly ? t("ac.nr") : t("ac.ne")}
    </div>
  );
}

function commonBucketLabel(bucket: ActivityBucket, tc: AppTranslator<"common">): string | null {
  if (bucket === "done") return tc("progress.done");
  if (bucket === "in-progress") return tc("progress.inProgress");
  if (bucket === "paused") return tc("progress.paused");
  return null;
}

function overviewBucketLabel(bucket: ActivityBucket, t: AppTranslator<"leadOverview">): string {
  if (bucket === "planned-current") return t("sh.ns2");
  if (bucket === "planned-next") return t("ac.bp");
  return t("ac.bd");
}

function BucketHeading({
  bucket,
  count,
}: {
  readonly bucket: ActivityBucket;
  readonly count: number;
}) {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const label = commonBucketLabel(bucket, tc) ?? overviewBucketLabel(bucket, t);
  return (
    <div className="mb-2 flex items-center gap-2">
      <span
        data-testid={`bucket-label-${bucket}`}
        className="font-[family-name:var(--font-sans)] text-[12px] font-bold uppercase tracking-[0.1em] text-[var(--color-muted-foreground)]"
      >
        {label}
      </span>
      <span className="inline-flex items-center rounded-[var(--radius-pill)] bg-[var(--color-muted)] px-2 py-0.5 text-xs font-semibold text-[var(--color-muted-foreground)]">
        {count}
      </span>
    </div>
  );
}

// Lifecycle shortcuts only make sense on unfinished current-week work.
function hasLifecycleShortcuts(entry: UnifiedActivityEntry): boolean {
  return entry.week === "current" && entry.bucket !== "done";
}

function ActivityBucketGroup({
  bucket,
  entries,
  risks,
  readOnly,
  publishedLockedIds,
  onEdit,
  onDelete,
  onMarkComplete,
  onMoveToNextWeek,
}: BucketCardProps & {
  readonly bucket: ActivityBucket;
  readonly entries: readonly UnifiedActivityEntry[];
}) {
  return (
    <div>
      <BucketHeading bucket={bucket} count={entries.length} />
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {entries.map((entry) => (
          <ItemCard
            key={`${entry.week}-${entry.item.id}`}
            item={entry.item}
            risks={risks}
            readOnly={readOnly}
            publishedLocked={publishedLockedIds?.has(entry.item.id)}
            onEdit={() => onEdit(entry)}
            onDelete={() => onDelete(entry)}
            onMarkComplete={hasLifecycleShortcuts(entry) ? onMarkComplete : undefined}
            onMoveToNextWeek={hasLifecycleShortcuts(entry) ? onMoveToNextWeek : undefined}
          />
        ))}
      </div>
    </div>
  );
}

function groupByBucket(
  entries: readonly UnifiedActivityEntry[],
): { bucket: ActivityBucket; entries: UnifiedActivityEntry[] }[] {
  return ACTIVITY_BUCKET_ORDER.map((bucket) => ({
    bucket,
    entries: entries.filter((entry) => entry.bucket === bucket),
  })).filter((group) => group.entries.length > 0);
}

export function ActivityBucketList({
  entries,
  risks,
  readOnly,
  publishedLockedIds,
  onEdit,
  onDelete,
  onMarkComplete,
  onMoveToNextWeek,
}: BucketCardProps & {
  readonly entries: readonly UnifiedActivityEntry[];
}): JSX.Element {
  return (
    <>
      {groupByBucket(entries).map((group) => (
        <ActivityBucketGroup
          key={group.bucket}
          bucket={group.bucket}
          entries={group.entries}
          risks={risks}
          readOnly={readOnly}
          publishedLockedIds={publishedLockedIds}
          onEdit={onEdit}
          onDelete={onDelete}
          onMarkComplete={onMarkComplete}
          onMoveToNextWeek={onMoveToNextWeek}
        />
      ))}
    </>
  );
}
