import { Button } from "@weeklyreport/ui/components/ui/button";
import { type LucideIcon, Minus } from "lucide-react";
import type { CSSProperties, JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { statusIcon } from "../../../../shared/lib/status/status-presentation";
import { UnbackedMarkNote } from "../../../../shared/ui/feedback/slide-status-badge";
import { RotatingChevron } from "../../../../shared/ui/report-shell/report-breadcrumb/rotating-chevron";
import type { WeeklyProductReport } from "../../../report-sections";
import { type ProductEssence, productEssence } from "../report-summary/product-summary";
import { CSS, HEADER_STATUS_TONE, STATUS_CONFIG, type StatusConfig } from "./accordion-tokens";

const EMPTY_CONFIG: StatusConfig = {
  avatarBg: CSS.muted,
  avatarText: CSS.mutedForeground,
};

const ESSENCE_CLASS =
  "line-clamp-2 text-compact text-[var(--color-foreground)] [overflow-wrap:anywhere] hyphens-auto";

// The line quotes a record, so it steps aside once the record itself is in
// sight: in the open section and on paper. A missing reason is said nowhere else.
function EssenceLine({
  essence,
  expanded,
}: {
  readonly essence: ProductEssence | null;
  readonly expanded: boolean;
}): JSX.Element | null {
  const t = useTranslations("headReports");
  if (essence?.kind === "missingReason") {
    return <span className={ESSENCE_CLASS}>{t("reportSummary.missingReason")}</span>;
  }
  if (essence === null || expanded) return null;
  return (
    <span data-print-hide="true" className={ESSENCE_CLASS}>
      {essence.text}
    </span>
  );
}

function HeaderIdentity({
  report,
  hasContent,
  expanded,
  config,
  statusLabel,
  statusTone,
  icon: StatusIcon,
}: {
  readonly report: WeeklyProductReport;
  readonly hasContent: boolean;
  readonly expanded: boolean;
  readonly config: StatusConfig;
  readonly statusLabel: string;
  readonly statusTone: string;
  readonly icon: LucideIcon;
}) {
  return (
    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 pr-3">
      <span
        className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-[var(--avatar-bg)] text-xs font-semibold text-[var(--avatar-fg)]"
        style={
          {
            "--avatar-bg": config.avatarBg,
            "--avatar-fg": config.avatarText,
          } as CSSProperties
        }
      >
        {report.initials}
      </span>
      <span className="flex min-w-0 grow basis-40 flex-col gap-0.5">
        <span className="flex min-w-0 flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-2.5">
          <span className="text-base font-semibold tracking-[-0.015em] [overflow-wrap:anywhere] hyphens-auto">
            {report.name}
          </span>
          <span
            className="inline-flex flex-shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-semibold"
            style={{ color: statusTone }}
          >
            <span
              data-status-icon="true"
              aria-hidden="true"
              className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center"
            >
              <StatusIcon aria-hidden="true" className="h-3.5 w-3.5" />
            </span>
            {statusLabel}
          </span>
        </span>
        <EssenceLine essence={hasContent ? productEssence(report) : null} expanded={expanded} />
        <UnbackedMarkNote mark={report.unbackedMark} />
        <span className="text-compact text-[var(--color-muted-foreground)] [overflow-wrap:anywhere] hyphens-auto">
          {report.leads}
        </span>
      </span>
    </span>
  );
}

export function AccordionHeader({
  report,
  hasContent,
  expanded,
  onToggle,
  toggleId,
  panelId,
}: {
  readonly report: WeeklyProductReport;
  readonly hasContent: boolean;
  readonly expanded: boolean;
  readonly onToggle: () => void;
  readonly toggleId: string;
  readonly panelId: string;
}): JSX.Element {
  const t = useTranslations("headReports");
  const config = hasContent ? STATUS_CONFIG[report.status] : EMPTY_CONFIG;
  const statusLabel = hasContent ? report.statusLabel : t("portfolio.noUpdates");
  const statusTone = hasContent ? HEADER_STATUS_TONE[report.status] : CSS.mutedForeground;
  const StatusIcon = hasContent ? statusIcon(report.status, "product") : Minus;
  return (
    <Button
      variant="bare"
      type="button"
      id={hasContent ? toggleId : undefined}
      data-print-content="true"
      className={`flex w-full items-center justify-between gap-3 p-4 text-left transition-[background-color,border-color,box-shadow] motion-reduce:transition-none ${
        hasContent
          ? "cursor-pointer hover:bg-[var(--color-surface-muted)]"
          : "cursor-default bg-[var(--color-background)] disabled:opacity-100 aria-disabled:cursor-default aria-disabled:opacity-100"
      }`}
      onClick={onToggle}
      disabled={!hasContent}
      aria-disabled={!hasContent}
      aria-expanded={hasContent ? expanded : undefined}
      aria-controls={hasContent ? panelId : undefined}
      data-product-accordion-toggle="true"
    >
      <HeaderIdentity
        report={report}
        hasContent={hasContent}
        expanded={expanded}
        config={config}
        statusLabel={statusLabel}
        statusTone={statusTone}
        icon={StatusIcon}
      />
      {hasContent ? (
        <RotatingChevron expanded={expanded} />
      ) : (
        <span className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
      )}
    </Button>
  );
}
