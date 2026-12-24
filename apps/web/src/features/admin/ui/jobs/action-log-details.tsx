"use client";

import type { AdminActionLogEvent } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Copy } from "lucide-react";
import { type JSX, useState } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { CopyValueButton } from "../../../../shared/ui/row-actions/copy-value-button";
import { DetailField } from "../../../../shared/ui/row-actions/detail-field";
import { copyToClipboard, formatTimestamp } from "../../model/action-log-format";
import { serializeActionLogEvent } from "../../model/action-log-model";
import { CorrelationDetail } from "../action-log-correlation-cell";

type CopyResult = "idle" | "success" | "error";

function copyStatusMessage(result: CopyResult, t: AppTranslator<"adminOps">): string {
  if (result === "success") return t("actionLog.copied");
  if (result === "error") return t("actionLog.copyFailed");
  return "";
}

function CopyButton({ onCopy }: { readonly onCopy: () => void }) {
  const t = useTranslations("adminOps");
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      aria-label={t("actionLog.copyDetailsAria")}
      onClick={onCopy}
    >
      <Copy aria-hidden="true" className="size-3.5" />
      {t("actionLog.copy")}
    </Button>
  );
}

function CopyDetailsControl({ row }: { readonly row: AdminActionLogEvent }) {
  const t = useTranslations("adminOps");
  const [copyResult, setCopyResult] = useState<CopyResult>("idle");

  async function copyDetails(): Promise<void> {
    const copied = await copyToClipboard(serializeActionLogEvent(row));
    setCopyResult(copied ? "success" : "error");
  }
  const onCopy = () => void copyDetails();

  return (
    <div className="flex items-center gap-2">
      <CopyButton onCopy={onCopy} />
      <span
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="min-w-20 text-compact text-[var(--color-muted-foreground)]"
      >
        {copyStatusMessage(copyResult, t)}
      </span>
    </div>
  );
}

function UserIdDetail({ userId }: { readonly userId: AdminActionLogEvent["userId"] }) {
  const t = useTranslations("adminOps");
  return (
    <DetailField
      label={t("actionLog.detailUserId")}
      value={userId}
      action={
        <CopyValueButton
          value={userId}
          ariaLabel={t("actionLog.copyUserIdAria", { value: userId })}
          copiedAriaLabel={t("actionLog.userIdCopiedAria", { value: userId })}
          copyLabel={t("actionLog.copy")}
          copiedLabel={t("actionLog.copied")}
          failedMessage={t("actionLog.copyFailedToast")}
        />
      }
    />
  );
}

interface DetailsProps {
  readonly row: AdminActionLogEvent;
  readonly timeZone: string;
}

function ActorDetails({ row, timeZone }: DetailsProps) {
  const t = useTranslations("adminOps");
  const common = useTranslations("common");
  const locale = useAppLocale();
  return (
    <>
      <DetailField label={t("actionLog.detailEventId")} value={row.id} />
      <DetailField
        label={t("actionLog.detailTimestamp")}
        value={`${formatTimestamp(row.createdAt, locale, timeZone)} (${row.createdAt})`}
      />
      <UserIdDetail userId={row.userId} />
      <DetailField
        label={t("actionLog.detailRole")}
        value={row.role === null ? null : common(`roles.${row.role}`)}
      />
    </>
  );
}

function RequestDetails({ row }: { readonly row: AdminActionLogEvent }) {
  const t = useTranslations("adminOps");
  return (
    <>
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
    </>
  );
}

export function ActionLogDetails({ row, timeZone }: DetailsProps): JSX.Element {
  const t = useTranslations("adminOps");
  return (
    <div className="rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm font-semibold text-[var(--color-foreground)]">
          {t("actionLog.safeEventDetails")}
        </div>
        <CopyDetailsControl row={row} />
      </div>
      <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <ActorDetails row={row} timeZone={timeZone} />
        <RequestDetails row={row} />
      </dl>
    </div>
  );
}
