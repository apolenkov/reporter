"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { Check, Copy } from "lucide-react";
import { type JSX, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { useTranslations } from "../../../i18n/provider";
import { HintTooltip } from "../../../shared/ui/report-shell/reason-tooltip";
import { copyToClipboard, shortId } from "../model/action-log-format";

const COPY_FEEDBACK_MS = 1500;

export function CorrelationCell({ value }: { readonly value: string }): JSX.Element {
  const t = useTranslations("adminOps");
  const [copied, setCopied] = useState(false);
  const feedbackTimer = useRef<number | null>(null);

  async function handleCopy() {
    const ok = await copyToClipboard(value);
    if (!ok) {
      toast.error(t("actionLog.copyFailedToast"));
      return;
    }
    setCopied(true);
    if (feedbackTimer.current !== null) {
      window.clearTimeout(feedbackTimer.current);
    }
    feedbackTimer.current = window.setTimeout(() => {
      setCopied(false);
      feedbackTimer.current = null;
    }, COPY_FEEDBACK_MS);
  }

  useEffect(() => {
    return () => {
      if (feedbackTimer.current !== null) {
        window.clearTimeout(feedbackTimer.current);
      }
    };
  }, []);

  return (
    <>
      <div className="flex items-center gap-2">
        <HintTooltip content={value}>
          <code className="font-mono text-xs text-[var(--color-foreground)]">{shortId(value)}</code>
        </HintTooltip>
        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={() => void handleCopy()}
          aria-label={
            copied
              ? t("actionLog.copiedReferenceAria", { value })
              : t("actionLog.copyReferenceAria", { value })
          }
        >
          {copied ? (
            <Check aria-hidden="true" className="size-3.5 text-[var(--color-primary)]" />
          ) : (
            <Copy aria-hidden="true" className="size-3.5" />
          )}
          {copied ? t("actionLog.copied") : t("actionLog.copy")}
        </Button>
      </div>
      {copied ? (
        <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">
          {t("actionLog.copied")}
        </span>
      ) : null}
    </>
  );
}
