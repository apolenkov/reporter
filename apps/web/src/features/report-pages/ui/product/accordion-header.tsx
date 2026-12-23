import type { UnbackedMark } from "@weeklyreport/shared";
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
  "order-2 line-clamp-2 min-w-0 text-compact text-[var(--color-foreground)] [overflow-wrap:anywhere] hyphens-auto max-md:basis-full";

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
    return (
      <span data-part="essence" className={ESSENCE_CLASS}>
        {t("reportSummary.missingReason")}
      </span>
    );
  }
  if (essence === null || expanded) return null;
  return (
    <span data-part="essence" data-print-hide="true" className={ESSENCE_CLASS}>
      {essence.kind === "text" ? essence.text : t("reportSummary.noOutcome")}
    </span>
  );
}

function SummaryLine({
  essence,
  expanded,
  mark,
}: {
  readonly essence: ProductEssence | null;
  readonly expanded: boolean;
  readonly mark: UnbackedMark | null | undefined;
}): JSX.Element {
  return (
    <span
      data-part="summary"
      className="contents min-w-0 md:col-span-2 md:row-start-2 md:flex md:flex-wrap md:items-baseline md:gap-x-3 print:contents"
    >
      <EssenceLine essence={essence} expanded={expanded} />
      {mark == null ? null : (
        <span data-part="note" className="order-4 min-w-0 max-w-full print:order-2">
          <UnbackedMarkNote mark={mark} />
        </span>
      )}
    </span>
  );
}

function StatusBadgeWord({
  icon: StatusIcon,
  label,
  tone,
}: {
  readonly icon: LucideIcon;
  readonly label: string;
  readonly tone: string;
}): JSX.Element {
  return (
    <span
      className="inline-flex flex-shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-semibold"
      style={{ color: tone }}
    >
      <span
        data-status-icon="true"
        aria-hidden="true"
        className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center"
      >
        <StatusIcon aria-hidden="true" className="h-3.5 w-3.5" />
      </span>
      {label}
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
  icon,
}: {
  readonly report: WeeklyProductReport;
  readonly hasContent: boolean;
  readonly expanded: boolean;
  readonly config: StatusConfig;
  readonly statusLabel: string;
  readonly statusTone: string;
  readonly icon: LucideIcon;
}): JSX.Element {
  const essence = hasContent ? productEssence(report) : null;
  return (
    <span className="flex min-w-0 flex-1 items-center gap-3 pr-3">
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
      <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5 md:grid md:grid-cols-[minmax(0,1fr)_fit-content(45%)] md:items-start md:gap-x-3 print:flex print:flex-col print:items-start">
        <span
          data-part="title"
          className="order-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 max-md:basis-full md:col-start-1 md:row-start-1 md:self-baseline"
        >
          <span className="min-w-0 text-base font-semibold tracking-[-0.015em] [overflow-wrap:anywhere] hyphens-auto">
            {report.name}
          </span>
          <StatusBadgeWord icon={icon} label={statusLabel} tone={statusTone} />
        </span>
        <SummaryLine essence={essence} expanded={expanded} mark={report.unbackedMark} />
        <span
          data-part="leads"
          className="order-3 min-w-0 max-w-full text-compact text-[var(--color-muted-foreground)] [overflow-wrap:anywhere] hyphens-auto md:order-none md:col-start-2 md:row-start-1 md:justify-self-end md:self-baseline md:text-right print:order-3 print:text-left"
        >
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
      className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-[background-color,border-color,box-shadow] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-ring)] motion-reduce:transition-none max-md:min-h-[var(--touch-target-min)] ${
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
