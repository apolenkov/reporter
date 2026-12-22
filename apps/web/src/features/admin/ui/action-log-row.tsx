"use client";

import type { AdminActionLogEvent } from "@weeklyreport/shared";
import { ChevronDown, Copy } from "lucide-react";
import { Fragment, type JSX, useId, useState } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../i18n/provider";
import {
  copyToClipboard,
  formatTimestamp,
  humanizeProcedure,
  shortId,
  statusLabel,
  truncate,
} from "../model/action-log-format";
import { serializeActionLogEvent } from "../model/action-log-model";
import { CorrelationCell } from "./action-log-correlation-cell";

const COLUMN_COUNT = 6;

const MAX_USER_ID_LENGTH = 18;

function UserCell({
  row,
  userName,
}: {
  readonly row: AdminActionLogEvent;
  readonly userName?: string | undefined;
}) {
  const common = useTranslations("common");
  return (
    <td className="px-4 py-3">
      <div
        className={`break-words text-compact text-[var(--color-foreground)]${userName ? " font-medium" : " font-mono"}`}
        title={row.userId}
      >
        {userName ?? truncate(row.userId, MAX_USER_ID_LENGTH)}
      </div>
      <div className="text-xs text-[var(--color-muted-foreground)]">
        {row.role ? common(`roles.${row.role}`) : "-"}
      </div>
    </td>
  );
}

function ProcedureCell({ row }: { readonly row: AdminActionLogEvent }) {
  return (
    <td className="px-4 py-3">
      <div
        className="text-compact font-semibold text-[var(--color-foreground)]"
        title={row.procedure}
      >
        {humanizeProcedure(row.procedure)}
      </div>
      {row.targetId ? (
        <div
          className="font-mono text-xs text-[var(--color-muted-foreground)]"
          title={row.targetId}
        >
          {shortId(row.targetId)}
        </div>
      ) : null}
    </td>
  );
}

function StatusCell({ row }: { readonly row: AdminActionLogEvent }) {
  const locale = useAppLocale();
  return (
    <td className="px-4 py-3">
      <span
        className={`inline-flex rounded-[var(--radius-pill)] px-2 py-0.5 text-xs font-semibold ${
          row.status === "success"
            ? "bg-[var(--color-success)] text-[var(--color-primary)]"
            : "bg-[var(--color-destructive)] text-[var(--color-destructive-foreground)]"
        }`}
      >
        {statusLabel(row.status, locale)}
      </span>
      {row.reason ? (
        <div
          className="mt-1 max-w-[240px] truncate text-compact text-[var(--color-muted-foreground)]"
          title={row.reason}
        >
          {row.reason}
        </div>
      ) : null}
    </td>
  );
}

function DetailField({ label, value }: { readonly label: string; readonly value: string | null }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold text-[var(--color-muted-foreground)]">{label}</dt>
      <dd className="mt-1 break-all font-mono text-xs text-[var(--color-foreground)]">
        {value ?? "-"}
      </dd>
    </div>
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

function ActionLogDetails({ row }: { readonly row: AdminActionLogEvent }) {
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
          <button
            type="button"
            aria-label={t("actionLog.copyDetailsAria")}
            onClick={() => void copyDetails()}
            className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-card)] px-3 text-compact font-semibold text-[var(--color-foreground)] hover:bg-[var(--color-surface-hover)] focus:outline-none focus:ring-2 focus:ring-[var(--color-ring)] md:min-h-8"
          >
            <Copy aria-hidden="true" className="size-3.5" />
            {t("actionLog.copy")}
          </button>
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
          value={`${formatTimestamp(row.createdAt, locale)} (${row.createdAt})`}
        />
        <DetailField label={t("actionLog.detailUserId")} value={row.userId} />
        <DetailField
          label={t("actionLog.detailRole")}
          value={row.role === null ? null : common(`roles.${row.role}`)}
        />
        <DetailField label={t("actionLog.detailProcedure")} value={row.procedure} />
        <DetailField label={t("actionLog.detailTargetId")} value={row.targetId} />
        <DetailField label={t("actionLog.detailStatus")} value={row.status} />
        <DetailField label={t("actionLog.detailReason")} value={row.reason} />
        <DetailField label={t("actionLog.detailIp")} value={row.ip} />
        <DetailField label={t("actionLog.detailCorrelationId")} value={row.correlationId} />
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
}: {
  readonly row: AdminActionLogEvent;
  readonly userName?: string | undefined;
}): JSX.Element {
  const t = useTranslations("adminOps");
  const locale = useAppLocale();
  const [expanded, setExpanded] = useState(false);
  const detailId = useId();

  return (
    <Fragment>
      <tr className="border-b border-[var(--color-border)] hover:bg-[var(--color-surface-hover)]">
        <td className="hidden whitespace-nowrap px-4 py-3 text-[var(--color-muted-foreground)] sm:table-cell">
          {formatTimestamp(row.createdAt, locale)}
        </td>
        <UserCell row={row} userName={userName} />
        <ProcedureCell row={row} />
        <StatusCell row={row} />
        <td className="hidden px-4 py-3 sm:table-cell">
          <CorrelationCell value={row.correlationId} />
        </td>
        <td className="px-4 py-3 text-right">
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={detailId}
            data-reveal-independence="source-bound-row-local"
            aria-label={expanded ? t("actionLog.hideDetailsAria") : t("actionLog.showDetailsAria")}
            onClick={() => setExpanded((current) => !current)}
            className="inline-flex min-h-11 items-center gap-1 rounded-[var(--radius-sm)] px-2 text-compact font-semibold text-[var(--color-foreground)] hover:bg-[var(--color-surface-hover)] focus:outline-none focus:ring-2 focus:ring-[var(--color-ring)] md:min-h-8"
          >
            {t("actionLog.detailsButton")}
            <ChevronDown
              aria-hidden="true"
              className={`size-3.5 ${expanded ? "rotate-180" : ""}`}
            />
          </button>
        </td>
      </tr>
      {expanded ? (
        <tr className="border-b border-[var(--color-border)] bg-[var(--color-card)]">
          <td colSpan={COLUMN_COUNT} className="px-4 py-3">
            <div
              id={detailId}
              role="region"
              aria-label={t("actionLog.detailsRegionAria", { id: row.id })}
            >
              <ActionLogDetails row={row} />
            </div>
          </td>
        </tr>
      ) : null}
    </Fragment>
  );
}
