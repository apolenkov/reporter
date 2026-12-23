"use client";

import { formatOrganizationMoment } from "@weeklyreport/shared";
import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import {
  Table,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@weeklyreport/ui/components/ui/data/table";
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
    <TableRow data-testid={`reminder-execution-${execution.id}`}>
      <TableCell>{execution.recipientEmail}</TableCell>
      <TableCell className="whitespace-nowrap text-[var(--color-muted-foreground)]">
        {formatOrganizationMoment(execution.scheduledFor, timeZone, locale)}
      </TableCell>
      <TableCell>
        <Badge tone="plain" className={`px-2 py-1 ${statusClass(execution.status)}`}>
          {t(STATUS_KEYS[execution.status])}
        </Badge>
      </TableCell>
      <TableCell className="whitespace-nowrap text-[var(--color-muted-foreground)]">
        {execution.sentAt ? formatOrganizationMoment(execution.sentAt, timeZone, locale) : "—"}
      </TableCell>
      <TableCell
        className={`max-w-[18rem] ${execution.errorMessage ? "text-[var(--color-destructive)]" : "text-[var(--color-muted-foreground)]"}`}
      >
        {execution.errorMessage ?? "—"}
      </TableCell>
    </TableRow>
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
        <EmptyState title={t("reminders.executions.empty")} />
      ) : (
        <>
          <p
            id={scrollHintId}
            className="mb-2 text-xs text-[var(--color-muted-foreground)] lg:hidden"
          >
            <span aria-hidden="true">↔</span> {t("reminders.executions.scrollHint")}
          </p>
          <Table
            label={t("reminders.executions.tableAria")}
            aria-describedby={scrollHintId}
            className="min-w-[44rem]"
          >
            <caption className="sr-only">{t("reminders.executions.caption")}</caption>
            <TableHeader>
              <TableRow>
                <TableHead>{t("reminders.executions.colRecipient")}</TableHead>
                <TableHead>{t("reminders.executions.colScheduled")}</TableHead>
                <TableHead>{t("reminders.executions.colStatus")}</TableHead>
                <TableHead>{t("reminders.executions.colSent")}</TableHead>
                <TableHead>{t("reminders.executions.colError")}</TableHead>
              </TableRow>
            </TableHeader>
            <tbody>
              {executions.map((execution) => (
                <ExecutionRow key={execution.id} execution={execution} timeZone={timeZone} />
              ))}
            </tbody>
          </Table>
        </>
      )}
    </section>
  );
}
