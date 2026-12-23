"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { HintTooltip } from "../../../shared/ui/report-shell/reason-tooltip";
import { CopyValueButton } from "../../../shared/ui/row-actions/copy-value-button";
import { shortId } from "../model/action-log-format";

export function CorrelationCell({ value }: { readonly value: string }): JSX.Element {
  const t = useTranslations("adminOps");
  return (
    <div className="flex items-center gap-2">
      <HintTooltip content={value}>
        <code className="font-mono text-xs text-[var(--color-foreground)]">{shortId(value)}</code>
      </HintTooltip>
      <CopyValueButton
        value={value}
        ariaLabel={t("actionLog.copyReferenceAria", { value })}
        copiedAriaLabel={t("actionLog.copiedReferenceAria", { value })}
        copyLabel={t("actionLog.copy")}
        copiedLabel={t("actionLog.copied")}
        failedMessage={t("actionLog.copyFailedToast")}
      />
    </div>
  );
}

/** The request code of one action, as a details entry. */
export function CorrelationDetail({ value }: { readonly value: string }): JSX.Element {
  const t = useTranslations("adminOps");
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold text-[var(--color-muted-foreground)]">
        {t("actionLog.detailCorrelationId")}
      </dt>
      <dd className="mt-1 min-w-0">
        <CorrelationCell value={value} />
      </dd>
    </div>
  );
}
