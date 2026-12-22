"use client";

import { formatOrganizationMoment } from "@weeklyreport/shared";
import { type JSX, useId } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import type { AdminReminderExecutionView } from "../../model/admin-types/admin-types";

interface ReminderExecutionListProps {
  readonly executions: readonly AdminReminderExecutionView[];
  readonly timeZone: string;
}

const STATUS_KEYS = {
  queued: "reminders.executions.statusQueued",
  sending: "reminders.executions.statusSending",
  sent: "reminders.executions.statusSent",
  failed: "reminders.executions.statusFailed",
} as const satisfies Record<AdminReminderExecutionView["status"], string>;

function statusClass(status: AdminReminderExecutionView["status"]): string {
  switch (status) {
    case "sent":
      return "bg-[var(--color-success)] text-[var(--color-success-foreground)]";
    case "failed":
      return "bg-[var(--color-status-blocked-bg)] text-[var(--color-destructive)]";
    case "sending":
      return "bg-[var(--color-status-at-risk-bg)] text-[var(--color-status-at-risk-fg)]";
    case "queued":
      return "bg-[var(--color-muted)] text-[var(--color-muted-foreground)]";
  }
}

const HEAD_CELL_CLASS = "px-3 py-3 font-semibold text-[var(--color-foreground)]";

function ExecutionRow({
  execution,
  timeZone,
}: {
  readonly execution: AdminReminderExecutionView;
  readonly timeZone: string;
}) {
  const t = useTranslations("adminOps");
  const locale = useAppLocale();
  return (
    <tr data-testid={`reminder-execution-${execution.id}`}>
      <td className="px-3 py-3 text-[var(--color-foreground)]">{execution.recipientEmail}</td>
      <td className="whitespace-nowrap px-3 py-3 text-[var(--color-muted-foreground)]">
        {formatOrganizationMoment(execution.scheduledFor, timeZone, locale)}
      </td>
      <td className="px-3 py-3">
        <span
          className={`inline-flex rounded-[var(--radius-pill)] px-2 py-1 text-xs font-semibold ${statusClass(execution.status)}`}
        >
          {t(STATUS_KEYS[execution.status])}
        </span>
      </td>
      <td className="whitespace-nowrap px-3 py-3 text-[var(--color-muted-foreground)]">
        {execution.sentAt ? formatOrganizationMoment(execution.sentAt, timeZone, locale) : "—"}
      </td>
      <td
        className={`max-w-[18rem] px-3 py-3 ${execution.errorMessage ? "text-[var(--color-destructive)]" : "text-[var(--color-muted-foreground)]"}`}
      >
        {execution.errorMessage ?? "—"}
      </td>
    </tr>
  );
}

export function ReminderExecutionList({
  executions,
  timeZone,
}: ReminderExecutionListProps): JSX.Element {
  const t = useTranslations("adminOps");
  const scrollHintId = useId();
  return (
    <section
      aria-labelledby="reminder-execution-heading"
      className="rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] p-4 shadow-[var(--shadow-card-compact)]"
    >
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2
            id="reminder-execution-heading"
            className="text-base font-semibold text-[var(--color-foreground)]"
          >
            {t("reminders.executions.heading")}
          </h2>
          <p className="text-sm text-[var(--color-muted-foreground)]">
            {t("reminders.executions.description")}
          </p>
        </div>
        <span className="text-xs text-[var(--color-muted-foreground)]">
          {t("reminders.executions.count", { count: executions.length })}
        </span>
      </div>

      {executions.length === 0 ? (
        <p className="rounded-[var(--radius-sm)] border border-dashed border-[var(--color-border)] px-3 py-4 text-sm text-[var(--color-muted-foreground)]">
          {t("reminders.executions.empty")}
        </p>
      ) : (
        <>
          <p
            id={scrollHintId}
            className="mb-2 text-xs text-[var(--color-muted-foreground)] lg:hidden"
          >
            <span aria-hidden="true">↔</span> {t("reminders.executions.scrollHint")}
          </p>
          <div
            role="region"
            aria-label={t("reminders.executions.tableAria")}
            aria-describedby={scrollHintId}
            tabIndex={0}
            className="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
          >
            <table className="w-full min-w-[44rem] text-left text-sm">
              <caption className="sr-only">{t("reminders.executions.caption")}</caption>
              <thead>
                <tr className="border-b border-[var(--color-border)] bg-[var(--color-background)]">
                  <th scope="col" className={HEAD_CELL_CLASS}>
                    {t("reminders.executions.colRecipient")}
                  </th>
                  <th scope="col" className={HEAD_CELL_CLASS}>
                    {t("reminders.executions.colScheduled")}
                  </th>
                  <th scope="col" className={HEAD_CELL_CLASS}>
                    {t("reminders.executions.colStatus")}
                  </th>
                  <th scope="col" className={HEAD_CELL_CLASS}>
                    {t("reminders.executions.colSent")}
                  </th>
                  <th scope="col" className={HEAD_CELL_CLASS}>
                    {t("reminders.executions.colError")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {executions.map((execution) => (
                  <ExecutionRow key={execution.id} execution={execution} timeZone={timeZone} />
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
