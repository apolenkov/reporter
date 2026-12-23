"use client";

import type { AdminActionLogEvent } from "@weeklyreport/shared";
import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { TableCell, TableRow } from "@weeklyreport/ui/components/ui/data/table";
import { ChevronDown, Copy } from "lucide-react";
import { Fragment, type JSX, useId, useState } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../i18n/provider";
import { CopyValueButton } from "../../../shared/ui/row-actions/copy-value-button";
import { DetailField } from "../../../shared/ui/row-actions/detail-field";
import {
  actorLabel,
  copyToClipboard,
  formatTimestamp,
  procedureLabel,
  reasonLabel,
  statusLabel,
} from "../model/action-log-format";
import { serializeActionLogEvent } from "../model/action-log-model";
import { CorrelationDetail } from "./action-log-correlation-cell";

const COLUMN_COUNT = 5;

function UserCell({
  row,
  userName,
}: {
  readonly row: AdminActionLogEvent;
  readonly userName?: string | null | undefined;
}) {
  const common = useTranslations("common");
  const locale = useAppLocale();
  return (
    <TableCell>
      <div
        className={`break-words text-compact text-[var(--color-foreground)]${userName ? " font-medium" : ""}`}
      >
        {actorLabel(row.userId, userName, locale)}
      </div>
      <div className="text-xs text-[var(--color-muted-foreground)]">
        {row.role ? common(`roles.${row.role}`) : "-"}
      </div>
    </TableCell>
  );
}

function ProcedureCell({ row }: { readonly row: AdminActionLogEvent }) {
  const locale = useAppLocale();
  return (
    <TableCell>
      <div className="text-compact font-semibold text-[var(--color-foreground)]">
        {procedureLabel(row.procedure, locale)}
      </div>
    </TableCell>
  );
}

function StatusBadge({ row }: { readonly row: AdminActionLogEvent }) {
  const locale = useAppLocale();
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Badge tone={row.status === "success" ? "success" : "destructive"} className="px-2">
        {statusLabel(row.status, locale)}
      </Badge>
      {row.reason ? (
        <span className="text-compact text-[var(--color-muted-foreground)]">
          {reasonLabel(row.reason, locale)}
        </span>
      ) : null}
    </span>
  );
}

function StatusCell({ row }: { readonly row: AdminActionLogEvent }) {
  return (
    <TableCell>
      <StatusBadge row={row} />
    </TableCell>
  );
}

function copyStatusMessage(
  result: "idle" | "success" | "error",
  t: AppTranslator<"adminOps">,
): string {
  if (result === "success") return t("actionLog.copied");
  if (result === "error") return t("actionLog.copyFailed");
  return "";
}

function ActionLogDetails({
  row,
  timeZone,
}: {
  readonly row: AdminActionLogEvent;
  readonly timeZone: string;
}) {
  const t = useTranslations("adminOps");
  const common = useTranslations("common");
  const locale = useAppLocale();
  const [copyResult, setCopyResult] = useState<"idle" | "success" | "error">("idle");

  async function copyDetails(): Promise<void> {
    const copied = await copyToClipboard(serializeActionLogEvent(row));
    setCopyResult(copied ? "success" : "error");
  }

  return (
    <div className="rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm font-semibold text-[var(--color-foreground)]">
          {t("actionLog.safeEventDetails")}
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={t("actionLog.copyDetailsAria")}
            onClick={() => void copyDetails()}
          >
            <Copy aria-hidden="true" className="size-3.5" />
            {t("actionLog.copy")}
          </Button>
          <span
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className="min-w-20 text-compact text-[var(--color-muted-foreground)]"
          >
            {copyStatusMessage(copyResult, t)}
          </span>
        </div>
      </div>
      <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <DetailField label={t("actionLog.detailEventId")} value={row.id} />
        <DetailField
          label={t("actionLog.detailTimestamp")}
          value={`${formatTimestamp(row.createdAt, locale, timeZone)} (${row.createdAt})`}
        />
        <DetailField
          label={t("actionLog.detailUserId")}
          value={row.userId}
          action={
            <CopyValueButton
              value={row.userId}
              ariaLabel={t("actionLog.copyUserIdAria", { value: row.userId })}
              copiedAriaLabel={t("actionLog.userIdCopiedAria", { value: row.userId })}
              copyLabel={t("actionLog.copy")}
              copiedLabel={t("actionLog.copied")}
              failedMessage={t("actionLog.copyFailedToast")}
            />
          }
        />
        <DetailField
          label={t("actionLog.detailRole")}
          value={row.role === null ? null : common(`roles.${row.role}`)}
        />
        <DetailField label={t("actionLog.detailProcedure")} value={row.procedure} />
        <DetailField label={t("actionLog.detailTargetId")} value={row.targetId} />
        <DetailField label={t("actionLog.detailStatus")} value={row.status} />
        <DetailField label={t("actionLog.detailReason")} value={row.reason} />
        <DetailField label={t("actionLog.detailIp")} value={row.ip} />
        <CorrelationDetail value={row.correlationId} />
        <DetailField
          label={t("actionLog.detailDuration")}
          value={t("actionLog.durationMs", { ms: String(row.durationMs) })}
        />
      </dl>
    </div>
  );
}

export function ActionLogRow({
  row,
  userName,
  timeZone,
}: {
  readonly row: AdminActionLogEvent;
  readonly userName?: string | null | undefined;
  readonly timeZone: string;
}): JSX.Element {
  const t = useTranslations("adminOps");
  const locale = useAppLocale();
  const [expanded, setExpanded] = useState(false);
  const detailId = useId();

  return (
    <Fragment>
      <TableRow className="hover:bg-[var(--color-surface-hover)]">
        <TableCell className="whitespace-nowrap text-[var(--color-muted-foreground)]">
          {formatTimestamp(row.createdAt, locale, timeZone)}
        </TableCell>
        <UserCell row={row} userName={userName} />
        <ProcedureCell row={row} />
        <StatusCell row={row} />
        <TableCell className="text-right" stickyEnd>
          <Button
            variant="bare"
            type="button"
            aria-expanded={expanded}
            aria-controls={detailId}
            data-reveal-independence="source-bound-row-local"
            aria-label={expanded ? t("actionLog.hideDetailsAria") : t("actionLog.showDetailsAria")}
            onClick={() => {
              setExpanded((current) => !current);
            }}
            className="inline-flex min-h-11 items-center gap-1 rounded-[var(--radius-sm)] px-2 text-compact font-semibold text-[var(--color-foreground)] hover:bg-[var(--color-surface-hover)] md:min-h-8"
          >
            {t("actionLog.detailsButton")}
            <ChevronDown
              aria-hidden="true"
              className={`size-3.5 ${expanded ? "rotate-180" : ""}`}
            />
          </Button>
        </TableCell>
      </TableRow>
      {expanded ? (
        <TableRow className="bg-[var(--color-card)]">
          <TableCell colSpan={COLUMN_COUNT}>
            <div
              id={detailId}
              role="region"
              aria-label={t("actionLog.detailsRegionAria", { id: row.id })}
            >
              <ActionLogDetails row={row} timeZone={timeZone} />
            </div>
          </TableCell>
        </TableRow>
      ) : null}
    </Fragment>
  );
}

export function ActionLogCard({
  row,
  userName,
  timeZone,
}: {
  readonly row: AdminActionLogEvent;
  readonly userName?: string | null | undefined;
  readonly timeZone: string;
}): JSX.Element {
  const t = useTranslations("adminOps");
  const common = useTranslations("common");
  const locale = useAppLocale();
  const [expanded, setExpanded] = useState(false);
  const detailId = useId();

  return (
    <li className="rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] shadow-[var(--shadow-card-resting)]">
      <Button
        variant="bare"
        type="button"
        className="flex min-h-11 w-full flex-col gap-2 p-4 text-left focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] focus-visible:outline-none"
        aria-expanded={expanded}
        aria-controls={detailId}
        data-reveal-independence="source-bound-row-local"
        onClick={() => {
          setExpanded((current) => !current);
        }}
      >
        <span className="flex flex-wrap items-start justify-between gap-2">
          <span className="text-compact text-[var(--color-muted-foreground)]">
            {formatTimestamp(row.createdAt, locale, timeZone)}
          </span>
          <StatusBadge row={row} />
        </span>
        <span className="text-sm font-semibold text-[var(--color-foreground)]">
          {procedureLabel(row.procedure, locale)}
        </span>
        <span
          className={`break-words text-compact text-[var(--color-foreground)]${userName ? " font-medium" : ""}`}
        >
          {actorLabel(row.userId, userName, locale)}
        </span>
        <span className="text-xs text-[var(--color-muted-foreground)]">
          {row.role ? common(`roles.${row.role}`) : "-"}
        </span>
        <span className="inline-flex items-center gap-1 text-compact font-semibold text-[var(--color-foreground)]">
          {t("actionLog.detailsButton")}
          <ChevronDown aria-hidden="true" className={`size-3.5 ${expanded ? "rotate-180" : ""}`} />
        </span>
      </Button>
      {expanded ? (
        <div
          id={detailId}
          role="region"
          aria-label={t("actionLog.detailsRegionAria", { id: row.id })}
          className="border-t border-[var(--color-border)] p-4"
        >
          <ActionLogDetails row={row} timeZone={timeZone} />
        </div>
      ) : null}
    </li>
  );
}
