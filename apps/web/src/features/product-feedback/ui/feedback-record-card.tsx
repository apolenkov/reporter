"use client";

import {
  type AgentationContext,
  FEEDBACK_STATUSES,
  type FeedbackCapabilities,
  type FeedbackStatus,
  type FeedbackThreadItem,
  type FeedbackType,
  formatOrganizationMomentWithYear,
} from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Select } from "@weeklyreport/ui/components/ui/forms/controls";
import { ChevronDown } from "lucide-react";
import { type JSX, useState } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../i18n/provider";
import { useOrganizationTimeZone } from "../../../shared/lib/auth/session-provider";
import type { FeedbackCaptureItem } from "./feedback-capture-evidence";
import { FeedbackRecordDetails } from "./feedback-record-details";
import { FeedbackRecordWorkflows } from "./feedback-record-workflows";
import { detailsToggleId } from "./feedback-removal-focus";

const STATUS_LABEL_KEYS = {
  open: "statuses.open",
  in_progress: "statuses.in_progress",
  resolved: "statuses.resolved",
  wont_fix: "statuses.wont_fix",
} as const satisfies Record<FeedbackStatus, string>;

const TYPE_LABEL_KEYS = {
  question: "types.question",
  change: "types.change",
  bug: "types.bug",
  other: "types.other",
} as const satisfies Record<FeedbackType, string>;

export function feedbackStatusLabel(
  status: FeedbackStatus,
  t: AppTranslator<"headFeedback">,
): string {
  return t(STATUS_LABEL_KEYS[status]);
}

export function feedbackTypeLabel(type: FeedbackType, t: AppTranslator<"headFeedback">): string {
  return t(TYPE_LABEL_KEYS[type]);
}
export interface FeedbackCardItem {
  readonly id: string;
  readonly type: FeedbackType;
  readonly status: FeedbackStatus;
  readonly url: string;
  readonly message: string;
  readonly authorName: string;
  readonly authorUserId: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly viewport: string;
  readonly annotations: readonly unknown[];
  readonly screenshotUrl?: string | null;
  readonly screenshotRegion?: {
    readonly xPct: number;
    readonly yPct: number;
    readonly wPct: number;
    readonly hPct: number;
  } | null;
  readonly diagnostics?: FeedbackCaptureItem["diagnostics"];
  readonly agentationSessionId?: string;
  readonly agentationAnnotationId?: string;
  readonly source: "agentation" | "legacy";
  readonly capabilities: FeedbackCapabilities;
  readonly thread: readonly FeedbackThreadItem[];
  readonly agentationContext: AgentationContext | null;
}
type RecordActions = Readonly<{
  onEdit?: ((id: string, comment: string) => Promise<void>) | undefined;
  onReply?: ((id: string, content: string) => Promise<void>) | undefined;
  onDismiss?: ((id: string, reason: string) => Promise<void>) | undefined;
  onDelete?: ((id: string) => Promise<void>) | undefined;
}>;

function useTimestampLine(item: FeedbackCardItem): string {
  const locale = useAppLocale();
  const t = useTranslations("headFeedback");
  const timeZone = useOrganizationTimeZone();
  const formatSubmitted = (value: Date): string =>
    formatOrganizationMomentWithYear(value, timeZone, { locale });
  const createdFormatted = formatSubmitted(item.createdAt);
  return item.updatedAt.getTime() === item.createdAt.getTime()
    ? t("card.submitted", { author: item.authorName, date: createdFormatted })
    : t("card.submittedUpdated", {
        author: item.authorName,
        created: createdFormatted,
        updated: formatSubmitted(item.updatedAt),
      });
}

function RecordSummary({ item }: { readonly item: FeedbackCardItem }) {
  const t = useTranslations("headFeedback");
  const timestampMeta = useTimestampLine(item);
  return (
    <div className="min-w-0 flex-1">
      <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-[var(--color-surface-muted)] px-2 py-1 font-medium">
          {feedbackTypeLabel(item.type, t)}
        </span>
        <span className="rounded-full border border-[var(--color-border)] px-2 py-1 font-medium">
          {item.source === "agentation" ? t("card.sourceAgentation") : t("card.sourceLegacy")}
        </span>
        <span className="truncate">{item.url}</span>
      </div>
      <p className="whitespace-pre-wrap text-sm text-[var(--color-foreground)]">{item.message}</p>
      <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">{timestampMeta}</p>
    </div>
  );
}

type FeedbackRecordCardProps = RecordActions &
  Readonly<{
    item: FeedbackCardItem;
    onChangeStatus: (id: string, status: FeedbackStatus) => void;
  }>;

export function FeedbackRecordCard({
  item,
  onChangeStatus,
  ...actions
}: FeedbackRecordCardProps): JSX.Element {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const hasCapture = item.annotations.length > 0 && Boolean(item.screenshotUrl);
  return (
    <article className="min-w-0 rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <RecordSummary item={item} />
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <StatusField item={item} onChangeStatus={onChangeStatus} />
        </div>
      </div>
      <CardActionBar
        {...actions}
        item={item}
        hasCapture={hasCapture}
        detailsOpen={detailsOpen}
        setDetailsOpen={setDetailsOpen}
      />
      <div id={`feedback-details-${item.id}`} hidden={!detailsOpen}>
        {detailsOpen ? <FeedbackRecordDetails item={item} hasCapture={hasCapture} /> : null}
      </div>
    </article>
  );
}

type DetailsToggleProps = Readonly<{
  itemId: string;
  hasCapture: boolean;
  detailsOpen: boolean;
  setDetailsOpen: (value: boolean | ((current: boolean) => boolean)) => void;
}>;

function DetailsToggle({ itemId, hasCapture, detailsOpen, setDetailsOpen }: DetailsToggleProps) {
  const t = useTranslations("headFeedback");
  return (
    <Button
      variant="bare"
      aria-controls={`feedback-details-${itemId}`}
      id={detailsToggleId(itemId)}
      className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm font-medium"
      onClick={() => {
        setDetailsOpen((current) => !current);
      }}
      type="button"
      aria-expanded={detailsOpen}
    >
      {hasCapture ? (
        <ChevronDown aria-hidden="true" className={`size-4 ${detailsOpen ? "rotate-180" : ""}`} />
      ) : null}
      {detailsOpen ? t("card.hideDetails") : t("card.details")}
    </Button>
  );
}

function CardActionBar({
  item,
  hasCapture,
  detailsOpen,
  setDetailsOpen,
  onEdit,
  onReply,
  onDismiss,
  onDelete,
}: RecordActions & Omit<DetailsToggleProps, "itemId"> & Readonly<{ item: FeedbackCardItem }>) {
  const { capabilities } = item;
  const showDismiss = capabilities.dismiss && item.status !== "wont_fix";
  return (
    <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--color-border)] pt-4">
      <DetailsToggle
        itemId={item.id}
        hasCapture={hasCapture}
        detailsOpen={detailsOpen}
        setDetailsOpen={setDetailsOpen}
      />
      <FeedbackRecordWorkflows
        item={item}
        onEdit={capabilities.editOriginal ? onEdit : undefined}
        onReply={capabilities.reply ? onReply : undefined}
        onDismiss={showDismiss ? onDismiss : undefined}
        onDelete={capabilities.delete ? onDelete : undefined}
      />
    </div>
  );
}

function statusLabelFor(
  status: FeedbackStatus,
  source: FeedbackCardItem["source"],
  t: AppTranslator<"headFeedback">,
): string {
  if (status !== "wont_fix") return feedbackStatusLabel(status, t);
  if (source === "agentation") return t("statuses.dismissed");
  return t("statuses.wontFixOnly");
}

type StatusFieldProps = Readonly<{
  item: FeedbackCardItem;
  onChangeStatus: (id: string, status: FeedbackStatus) => void;
}>;

function StatusBadge({ label }: { readonly label: string }) {
  return (
    <span className="rounded-full border border-[var(--color-border)] px-2 py-1 text-xs">
      {label}
    </span>
  );
}

function StatusSelect({ item, onChangeStatus }: StatusFieldProps) {
  const t = useTranslations("headFeedback");
  const statuses = FEEDBACK_STATUSES.filter(
    (status) => !(item.source === "agentation" && status === "wont_fix"),
  );
  return (
    <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
      {t("card.statusLabel")}
      <Select
        className="w-auto"
        aria-label={t("card.statusForAria", { author: item.authorName })}
        onChange={(event) => {
          onChangeStatus(item.id, event.target.value as FeedbackStatus);
        }}
        value={item.status}
      >
        {statuses.map((status) => (
          <option key={status} value={status}>
            {statusLabelFor(status, item.source, t)}
          </option>
        ))}
      </Select>
    </label>
  );
}

function StatusField({ item, onChangeStatus }: StatusFieldProps) {
  const t = useTranslations("headFeedback");
  if (item.source === "agentation" && item.status === "wont_fix") {
    return <StatusBadge label={t("statuses.dismissed")} />;
  }
  if (!item.capabilities.triage) {
    return <StatusBadge label={statusLabelFor(item.status, item.source, t)} />;
  }
  return <StatusSelect item={item} onChangeStatus={onChangeStatus} />;
}
