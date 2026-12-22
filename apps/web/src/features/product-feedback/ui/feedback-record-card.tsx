"use client";

import {
  type AgentationContext,
  FEEDBACK_STATUSES,
  type FeedbackCapabilities,
  type FeedbackStatus,
  type FeedbackThreadItem,
  type FeedbackType,
} from "@weeklyreport/shared";
import { ChevronDown } from "lucide-react";
import { type JSX, useState } from "react";

import type { AppLocale } from "../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../i18n/provider";
import { createFormatterFor } from "../../../i18n/translate";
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
type FeedbackCapability = FeedbackCapabilities;
function formatSubmitted(value: Date, locale: AppLocale): string {
  return createFormatterFor(locale).dateTime(value, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
export function FeedbackRecordCard({
  item,
  onChangeStatus,
  onEdit,
  onReply,
  onDismiss,
  onDelete,
}: {
  readonly item: FeedbackCardItem;
  readonly onChangeStatus: (id: string, status: FeedbackStatus) => void;
  readonly onEdit?: ((id: string, comment: string) => Promise<void>) | undefined;
  readonly onReply?: ((id: string, content: string) => Promise<void>) | undefined;
  readonly onDismiss?: ((id: string, reason: string) => Promise<void>) | undefined;
  readonly onDelete?: ((id: string) => Promise<void>) | undefined;
}): JSX.Element {
  const locale = useAppLocale();
  const t = useTranslations("headFeedback");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const hasAnnotation = item.annotations.length > 0;
  const hasCapture = hasAnnotation && Boolean(item.screenshotUrl);
  const sourceLabel =
    item.source === "agentation" ? t("card.sourceAgentation") : t("card.sourceLegacy");
  const capabilities = item.capabilities;
  const createdFormatted = formatSubmitted(item.createdAt, locale);
  const timestampMeta =
    item.updatedAt.getTime() === item.createdAt.getTime()
      ? t("card.submitted", { author: item.authorName, date: createdFormatted })
      : t("card.submittedUpdated", {
          author: item.authorName,
          created: createdFormatted,
          updated: formatSubmitted(item.updatedAt, locale),
        });
  return (
    <article className="min-w-0 rounded-xl border border-[var(--color-border)] bg-[var(--color-card)] p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-full bg-[var(--color-surface-muted)] px-2 py-1 font-medium">
              {feedbackTypeLabel(item.type, t)}
            </span>
            <span className="rounded-full border border-[var(--color-border)] px-2 py-1 font-medium">
              {sourceLabel}
            </span>
            <span className="truncate">{item.url}</span>
          </div>
          <p className="whitespace-pre-wrap text-sm text-[var(--color-foreground)]">
            {item.message}
          </p>
          <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">{timestampMeta}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <StatusField item={item} onChangeStatus={onChangeStatus} />
        </div>
      </div>
      <CardActionBar
        item={item}
        hasCapture={hasCapture}
        detailsOpen={detailsOpen}
        setDetailsOpen={setDetailsOpen}
        capabilities={capabilities}
        onEdit={onEdit}
        onReply={onReply}
        onDismiss={onDismiss}
        onDelete={onDelete}
      />
      <div id={`feedback-details-${item.id}`} hidden={!detailsOpen}>
        {detailsOpen ? <FeedbackRecordDetails item={item} hasCapture={hasCapture} /> : null}
      </div>
    </article>
  );
}

function CardActionBar({
  item,
  hasCapture,
  detailsOpen,
  setDetailsOpen,
  capabilities,
  onEdit,
  onReply,
  onDismiss,
  onDelete,
}: {
  readonly item: FeedbackCardItem;
  readonly hasCapture: boolean;
  readonly detailsOpen: boolean;
  readonly setDetailsOpen: (value: boolean | ((current: boolean) => boolean)) => void;
  readonly capabilities: FeedbackCapability;
  readonly onEdit?: ((id: string, comment: string) => Promise<void>) | undefined;
  readonly onReply?: ((id: string, content: string) => Promise<void>) | undefined;
  readonly onDismiss?: ((id: string, reason: string) => Promise<void>) | undefined;
  readonly onDelete?: ((id: string) => Promise<void>) | undefined;
}) {
  const t = useTranslations("headFeedback");
  const showDismiss = capabilities.dismiss && item.status !== "wont_fix";
  return (
    <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--color-border)] pt-4">
      <button
        aria-controls={`feedback-details-${item.id}`}
        id={detailsToggleId(item.id)}
        className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
        onClick={() => setDetailsOpen((current) => !current)}
        type="button"
        aria-expanded={detailsOpen}
      >
        {hasCapture ? (
          <ChevronDown aria-hidden="true" className={`size-4 ${detailsOpen ? "rotate-180" : ""}`} />
        ) : null}
        {detailsOpen ? t("card.hideDetails") : t("card.details")}
      </button>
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

function StatusField({
  item,
  onChangeStatus,
}: {
  readonly item: FeedbackCardItem;
  readonly onChangeStatus: (id: string, status: FeedbackStatus) => void;
}) {
  const t = useTranslations("headFeedback");
  const statuses = FEEDBACK_STATUSES.filter(
    (status) => !(item.source === "agentation" && status === "wont_fix"),
  );
  if (item.source === "agentation" && item.status === "wont_fix") {
    return (
      <span className="rounded-full border border-[var(--color-border)] px-2 py-1 text-xs">
        {t("statuses.dismissed")}
      </span>
    );
  }
  if (!item.capabilities.triage) {
    return (
      <span className="rounded-full border border-[var(--color-border)] px-2 py-1 text-xs">
        {statusLabelFor(item.status, item.source, t)}
      </span>
    );
  }
  return (
    <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
      {t("card.statusLabel")}
      <select
        aria-label={t("card.statusForAria", { author: item.authorName })}
        className="rounded-lg border border-[var(--color-border)] bg-transparent px-2 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
        onChange={(event) => onChangeStatus(item.id, event.target.value as FeedbackStatus)}
        value={item.status}
      >
        {statuses.map((status) => (
          <option key={status} value={status}>
            {statusLabelFor(status, item.source, t)}
          </option>
        ))}
      </select>
    </label>
  );
}
