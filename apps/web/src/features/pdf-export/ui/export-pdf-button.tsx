"use client";

import type { PeriodStatus } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@weeklyreport/ui/components/ui/sheet/tooltip";
import { type JSX, useState } from "react";

import { useTranslations } from "../../../i18n/provider";
import { usePdfExportJob } from "./pdf-export-job/use-pdf-export-job";

const DISABLED_TRIGGER_CLASS =
  "inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-1";
const FALLBACK_LINK_CLASS =
  "inline-flex min-h-8 max-md:min-h-[var(--touch-target-min)] items-center rounded-[var(--radius-pill)] px-3 text-sm font-semibold text-[var(--color-brand-accent)] underline-offset-4 hover:bg-[var(--color-success)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-1";

interface ExportPdfButtonProps {
  readonly reportId: string;
  readonly periodStatus: PeriodStatus;
}

function RecoveryNotice() {
  const t = useTranslations("site");
  return (
    <>
      <p role="alert" className="text-sm text-[var(--color-destructive)]">
        {t("pdf.recoveryMessage")}
      </p>
      <a href="/pdf-exports" className={FALLBACK_LINK_CLASS}>
        {t("pdf.openPdfExports")}
      </a>
    </>
  );
}

interface ExportActionButtonProps {
  readonly disabled: boolean;
  readonly isGenerating: boolean;
  readonly onExport: () => void;
  readonly describedBy?: string | undefined;
}

function ExportActionButton(props: ExportActionButtonProps) {
  const { disabled, isGenerating, onExport, describedBy } = props;
  const t = useTranslations("site");
  const exportLabel = t("pdf.exportPdf");
  return (
    <Button
      type="button"
      variant={isGenerating ? "default" : "outline"}
      size="sm"
      aria-label={exportLabel}
      onClick={onExport}
      disabled={disabled && !isGenerating}
      busy={isGenerating}
      replacesIcon
      aria-describedby={describedBy}
      className="shrink-0 lg:w-8 lg:px-0"
    >
      {isGenerating ? null : <ExportPdfIcon />}
      <span className="lg:sr-only">{exportLabel}</span>
    </Button>
  );
}

interface UnavailableExportProps {
  readonly disabledReasonId: string;
  readonly disabledReason: string;
  readonly disabled: boolean;
  readonly isGenerating: boolean;
  readonly onExport: () => void;
  readonly tooltipOpen: boolean;
  readonly onTooltipOpenChange: (open: boolean) => void;
}

function UnavailableExport(props: UnavailableExportProps) {
  const t = useTranslations("site");
  const { disabledReasonId, tooltipOpen } = props;
  return (
    <TooltipProvider delayDuration={0}>
      <Tooltip open={tooltipOpen} onOpenChange={props.onTooltipOpenChange}>
        <TooltipTrigger asChild>
          <span
            data-testid="export-pdf-disabled-trigger"
            role="group"
            aria-label={t("pdf.exportUnavailable")}
            aria-describedby={tooltipOpen ? undefined : disabledReasonId}
            tabIndex={0}
            className={DISABLED_TRIGGER_CLASS}
          >
            <ExportActionButton
              disabled={props.disabled}
              isGenerating={props.isGenerating}
              onExport={props.onExport}
              describedBy={disabledReasonId}
            />
          </span>
        </TooltipTrigger>
        <TooltipContent side="bottom" align="center" sideOffset={6}>
          {props.disabledReason}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

// Below lg the labelled pill has a visible caption for touch users.
// The compact desktop icon keeps the tooltip and the screen reader description.
function UnavailableReason({ id, reason }: { readonly id: string; readonly reason: string }) {
  const t = useTranslations("site");
  return (
    <>
      <span id={id} className="sr-only">
        {reason}
      </span>
      <span
        aria-hidden="true"
        data-testid="export-pdf-disabled-caption"
        className="text-compact text-[var(--color-muted-foreground)] lg:hidden"
      >
        {t("pdf.disabledCaption")}
      </span>
    </>
  );
}

function ExportOutcome({
  job: { fallbackUrl, recoveryRequired, isGenerating },
}: {
  readonly job: Pick<
    ReturnType<typeof usePdfExportJob>,
    "fallbackUrl" | "recoveryRequired" | "isGenerating"
  >;
}) {
  const t = useTranslations("site");
  return (
    <>
      {isGenerating ? (
        <p role="status" className="text-compact text-[var(--color-muted-foreground)]">
          {t("pdf.preparing")}
        </p>
      ) : null}
      {fallbackUrl !== null ? (
        <a href={fallbackUrl} download className={FALLBACK_LINK_CLASS}>
          {t("pdf.downloadPdf")}
        </a>
      ) : null}
      {recoveryRequired ? <RecoveryNotice /> : null}
    </>
  );
}

// Disabled while editable (incl. reopen): backend exports only the
// published read model.
export function ExportPdfButton({ reportId, periodStatus }: ExportPdfButtonProps): JSX.Element {
  const t = useTranslations("site");
  // The open tooltip supplies its description; the closed trigger uses the
  // permanent reason so assistive tech receives the prerequisite once.
  const [tooltipOpen, setTooltipOpen] = useState(false);
  const job = usePdfExportJob({ reportId, periodStatus });
  const { isExportable, isGenerating, disabled, handleExport } = job;
  const disabledReasonId = `${reportId}-export-pdf-disabled-reason`;
  const disabledReason = t("pdf.disabledReason");
  const action = { disabled, isGenerating, onExport: handleExport };
  return (
    <>
      {!isExportable ? (
        <div className="flex flex-wrap items-center gap-2">
          <UnavailableExport
            {...action}
            {...{ disabledReasonId, disabledReason, tooltipOpen }}
            onTooltipOpenChange={setTooltipOpen}
          />
          <UnavailableReason id={disabledReasonId} reason={disabledReason} />
        </div>
      ) : (
        <ExportActionButton {...action} />
      )}
      <ExportOutcome job={job} />
    </>
  );
}

// 14×14 icons, centred in the 32px ToolbarIconButton circle (matches SaveNowButton).
function ExportPdfIcon() {
  return (
    <svg
      data-testid="export-pdf-icon"
      aria-hidden="true"
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}
