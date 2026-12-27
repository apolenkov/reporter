"use client";

import { formatOrganizationMoment } from "@weeklyreport/shared";
import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import {
  Table,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@weeklyreport/ui/components/ui/data/table";
import { ChevronDown } from "lucide-react";
import { Fragment, type JSX, useId, useState } from "react";

import { useAppLocale, useTranslations } from "../../../../../i18n/provider";
import { CopyValueButton } from "../../../../../shared/ui/row-actions/copy-value-button";
import { DetailField } from "../../../../../shared/ui/row-actions/detail-field";
import type { AdminReminderExecutionView } from "../../../model/admin-types/admin-types";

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

interface ExecutionRowProps {
  readonly execution: AdminReminderExecutionView;
  readonly timeZone: string;
}

function ExecutionCells({ execution, timeZone }: ExecutionRowProps) {
  const t = useTranslations("adminOps");
  const locale = useAppLocale();
  return (
    <>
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
    </>
  );
}

function FailureDetailsRow({
  detailId,
  recipient,
  error,
}: {
  readonly detailId: string;
  readonly recipient: string;
  readonly error: string;
}) {
  const t = useTranslations("adminOps");
  return (
    <TableRow>
      <TableCell colSpan={5}>
        <div
          id={detailId}
          role="region"
          aria-label={t("reminders.executions.detailsRegionAria", { recipient })}
        >
          <ExecutionFailureDetails error={error} />
        </div>
      </TableCell>
    </TableRow>
  );
}

function ExecutionRow({ execution, timeZone }: ExecutionRowProps) {
  const [expanded, setExpanded] = useState(false);
  const detailId = useId();
  const onToggle = () => {
    setExpanded((current) => !current);
  };
  const { recipientEmail: recipient, errorMessage } = execution;
  return (
    <Fragment>
      <TableRow data-testid={`reminder-execution-${execution.id}`}>
        <ExecutionCells execution={execution} timeZone={timeZone} />
        {errorMessage === null ? (
          <TableCell className="text-[var(--color-muted-foreground)]">—</TableCell>
        ) : (
          <ExecutionFailureCell
            recipient={recipient}
            expanded={expanded}
            detailId={detailId}
            onToggle={onToggle}
          />
        )}
      </TableRow>
      {expanded && errorMessage !== null ? (
        <FailureDetailsRow detailId={detailId} recipient={recipient} error={errorMessage} />
      ) : null}
    </Fragment>
  );
}

interface FailureToggleProps {
  readonly expanded: boolean;
  readonly detailId: string;
  readonly onToggle: () => void;
  readonly recipient: string;
}

function FailureToggle({ expanded, detailId, onToggle, recipient }: FailureToggleProps) {
  const t = useTranslations("adminOps");
  return (
    <Button
      type="button"
      variant="bare"
      aria-expanded={expanded}
      aria-controls={detailId}
      aria-label={
        expanded
          ? t("reminders.executions.hideDetailsAria", { recipient })
          : t("reminders.executions.showDetailsAria", { recipient })
      }
      onClick={onToggle}
      className="ml-2 inline-flex min-h-11 items-center gap-1 rounded-[var(--radius-sm)] px-2 text-compact font-semibold text-[var(--color-foreground)] hover:bg-[var(--color-surface-hover)] md:min-h-8"
    >
      {t("reminders.executions.detailsButton")}
      <ChevronDown aria-hidden="true" className={`size-3.5 ${expanded ? "rotate-180" : ""}`} />
    </Button>
  );
}

// The row says the failure in the reader's language; the raw text is a detail.
function ExecutionFailureCell(props: FailureToggleProps) {
  const t = useTranslations("adminOps");
  return (
    <TableCell>
      <span className="text-[var(--color-destructive)]">
        {t("reminders.executions.failedSummary")}
      </span>
      <FailureToggle {...props} />
    </TableCell>
  );
}

function ExecutionFailureDetails({ error }: { readonly error: string }) {
  const t = useTranslations("adminOps");
  return (
    <dl>
      <DetailField
        label={t("reminders.executions.detailError")}
        value={error}
        action={
          <CopyValueButton
            value={error}
            ariaLabel={t("reminders.executions.copyErrorAria")}
            copiedAriaLabel={t("reminders.executions.errorCopiedAria")}
            copyLabel={t("reminders.executions.copy")}
            copiedLabel={t("reminders.executions.copied")}
            failedMessage={t("reminders.executions.copyFailed")}
          />
        }
      />
    </dl>
  );
}

function ExecutionsHeading({ count }: { readonly count: number }) {
  const t = useTranslations("adminOps");
  return (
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
        {t("reminders.executions.count", { count })}
      </span>
    </div>
  );
}

function ExecutionsTableHead() {
  const t = useTranslations("adminOps");
  return (
    <TableHeader>
      <TableRow>
        <TableHead>{t("reminders.executions.colRecipient")}</TableHead>
        <TableHead>{t("reminders.executions.colScheduled")}</TableHead>
        <TableHead>{t("reminders.executions.colStatus")}</TableHead>
        <TableHead>{t("reminders.executions.colSent")}</TableHead>
        <TableHead>{t("reminders.executions.colError")}</TableHead>
      </TableRow>
    </TableHeader>
  );
}

function ExecutionsTable({
  executions,
  timeZone,
  scrollHintId,
}: ReminderExecutionListProps & { readonly scrollHintId: string }) {
  const t = useTranslations("adminOps");
  return (
    <>
      <p id={scrollHintId} className="mb-2 text-xs text-[var(--color-muted-foreground)] lg:hidden">
        <span aria-hidden="true">↔</span> {t("reminders.executions.scrollHint")}
      </p>
      <Table
        label={t("reminders.executions.tableAria")}
        aria-describedby={scrollHintId}
        className="min-w-[44rem]"
      >
        <caption className="sr-only">{t("reminders.executions.caption")}</caption>
        <ExecutionsTableHead />
        <tbody>
          {executions.map((execution) => (
            <ExecutionRow key={execution.id} execution={execution} timeZone={timeZone} />
          ))}
        </tbody>
      </Table>
    </>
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
      <ExecutionsHeading count={executions.length} />
      {executions.length === 0 ? (
        <EmptyState title={t("reminders.executions.empty")} />
      ) : (
        <ExecutionsTable executions={executions} timeZone={timeZone} scrollHintId={scrollHintId} />
      )}
    </section>
  );
}
