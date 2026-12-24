"use client";

import { formatOrganizationMomentWithYear } from "@weeklyreport/shared";
import type { JSX } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../i18n/provider";
import { useOrganizationTimeZone } from "../../../shared/lib/auth/session-provider";
import { FeedbackCaptureEvidence } from "./feedback-capture-evidence";
import type { FeedbackCardItem } from "./feedback-record-card";

const CONTEXT_FIELDS = [
  ["element", "details.ctxElement"],
  ["elementPath", "details.ctxElementPath"],
  ["selectedText", "details.ctxSelectedText"],
  ["nearbyText", "details.ctxNearbyText"],
  ["sourceFile", "details.ctxSourceFile"],
  ["reactComponents", "details.ctxReactComponents"],
  ["accessibility", "details.ctxAccessibility"],
] as const;

function ThreadMessage({
  item,
  message,
}: {
  readonly item: FeedbackCardItem;
  readonly message: FeedbackCardItem["thread"][number];
}) {
  const locale = useAppLocale();
  const t = useTranslations("headFeedback");
  const timeZone = useOrganizationTimeZone();
  return (
    <p className="rounded-lg border border-[var(--color-border)] p-3 text-sm">
      <span className="font-medium">{threadActor(item, message, t)}</span>
      <span className="ml-2 text-xs text-[var(--color-muted-foreground)]">
        {formatOrganizationMomentWithYear(new Date(message.timestamp), timeZone, { locale })}
      </span>
      <br />
      {message.content}
    </p>
  );
}

function Conversation({ item }: { readonly item: FeedbackCardItem }) {
  const t = useTranslations("headFeedback");
  return (
    <section aria-label={t("details.threadAria")} className="mt-4 space-y-3">
      <h2 className="text-sm font-semibold">{t("details.conversation")}</h2>
      <div className="rounded-lg bg-[var(--color-surface-muted)] p-3 text-sm">
        <p className="font-medium">{t("details.originalBy", { author: item.authorName })}</p>
        <p className="mt-1 whitespace-pre-wrap">{item.message}</p>
      </div>
      {item.thread.map((message) => (
        <ThreadMessage key={message.id} item={item} message={message} />
      ))}
      {item.thread.length === 0 ? (
        <p className="text-sm text-[var(--color-muted-foreground)]">{t("details.noReplies")}</p>
      ) : null}
    </section>
  );
}

export function FeedbackRecordDetails({
  item,
  hasCapture,
}: {
  readonly item: FeedbackCardItem;
  readonly hasCapture: boolean;
}): JSX.Element {
  const renderedContext =
    item.agentationContext !== null && Object.values(item.agentationContext).some(Boolean)
      ? item.agentationContext
      : null;
  return (
    <div className="mt-4 border-t border-[var(--color-border)] pt-4">
      <FeedbackRecordIdentity item={item} />
      {hasCapture ? <FeedbackCaptureEvidence item={item} /> : null}
      {renderedContext ? <ContextBlock context={renderedContext} /> : null}
      <Conversation item={item} />
    </div>
  );
}

function recordFields(item: FeedbackCardItem, t: AppTranslator<"headFeedback">) {
  const notRecorded = t("details.notRecorded");
  return [
    ["page", t("details.page"), item.url],
    ...(item.source === "agentation"
      ? ([
          ["session", t("details.session"), item.agentationSessionId ?? notRecorded],
          ["annotation", t("details.annotation"), item.agentationAnnotationId ?? notRecorded],
        ] as const)
      : []),
  ] as const;
}

function FeedbackRecordIdentity({ item }: { readonly item: FeedbackCardItem }) {
  const t = useTranslations("headFeedback");
  const fields = recordFields(item, t);
  const agentation = item.source === "agentation";
  return (
    <section
      aria-label={agentation ? t("details.agentationRecord") : t("details.feedbackRecord")}
      className="grid gap-2 rounded-lg border border-[var(--color-border)] p-3 text-sm sm:grid-cols-3"
    >
      <h2 className="font-semibold sm:col-span-3">
        {agentation ? t("details.agentationRecord") : t("details.recordedPage")}
      </h2>
      {fields.map(([key, label, value]) => (
        <p className="min-w-0" key={key}>
          <span className="font-medium">{label}</span>
          <br />
          <code className="break-all text-xs text-[var(--color-muted-foreground)]">{value}</code>
        </p>
      ))}
    </section>
  );
}

function threadActor(
  item: FeedbackCardItem,
  message: FeedbackCardItem["thread"][number],
  t: AppTranslator<"headFeedback">,
): string {
  if (message.role === "agent") return t("details.agent");
  if (message.authorUserId === item.authorUserId) return item.authorName;
  return message.authorUserId
    ? t("details.userWithId", { id: message.authorUserId })
    : t("details.user");
}
function ContextBlock({
  context,
}: {
  readonly context: NonNullable<FeedbackCardItem["agentationContext"]>;
}) {
  const t = useTranslations("headFeedback");
  return (
    <section
      aria-label={t("details.targetAria")}
      className="mt-4 grid gap-2 rounded-lg border border-[var(--color-border)] p-3 text-sm sm:grid-cols-2"
    >
      <h2 className="sm:col-span-2 font-semibold">{t("details.capturedTargetContext")}</h2>
      {CONTEXT_FIELDS.map(([field, labelKey]) =>
        context[field] ? (
          <p className="min-w-0" key={field}>
            <span className="font-medium">{t(labelKey)}</span>
            <br />
            <span className="break-words text-[var(--color-muted-foreground)]">
              {context[field]}
            </span>
          </p>
        ) : null,
      )}
    </section>
  );
}
