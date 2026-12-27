"use client";

import type { AdminActionLogEvent } from "@weeklyreport/shared";
import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { TableCell, TableRow } from "@weeklyreport/ui/components/ui/data/table";
import { ChevronDown } from "lucide-react";
import { Fragment, type JSX, useId, useState } from "react";

import { useAppLocale, useTranslations } from "../../../i18n/provider";
import {
  actorLabel,
  formatTimestamp,
  procedureLabel,
  reasonLabel,
  statusLabel,
} from "../model/action-log-format";
import { ActionLogDetails } from "./jobs/action-log-details";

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
      <div className="relative top-px text-xs text-[var(--color-muted-foreground)]">
        {row.role ? common(`roles.${row.role}`) : "-"}
      </div>
    </TableCell>
  );
}

function AffectedUser({ targetName }: { readonly targetName?: string | null | undefined }) {
  const t = useTranslations("adminOps");
  if (targetName === undefined) return null;
  return (
    <span className="block break-words text-compact text-[var(--color-muted-foreground)]">
      {targetName
        ? t("actionLog.affectedUser", { name: targetName })
        : t("actionLog.affectedUserUnknown")}
    </span>
  );
}

function ProcedureCell({ row, targetName }: Pick<ActionLogEntryProps, "row" | "targetName">) {
  const locale = useAppLocale();
  return (
    <TableCell>
      <div className="text-compact font-semibold text-[var(--color-foreground)]">
        {procedureLabel(row.procedure, locale)}
      </div>
      <AffectedUser targetName={targetName} />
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

interface ActionLogEntryProps {
  readonly row: AdminActionLogEvent;
  readonly userName?: string | null | undefined;
  readonly targetName?: string | null | undefined;
  readonly timeZone: string;
}

interface DisclosureProps {
  readonly expanded: boolean;
  readonly detailId: string;
  readonly onToggle: () => void;
}

function RowToggleButton({ expanded, detailId, onToggle }: DisclosureProps) {
  const t = useTranslations("adminOps");
  return (
    <Button
      variant="bare"
      type="button"
      aria-expanded={expanded}
      aria-controls={detailId}
      data-reveal-independence="source-bound-row-local"
      aria-label={expanded ? t("actionLog.hideDetailsAria") : t("actionLog.showDetailsAria")}
      onClick={onToggle}
      className="inline-flex min-h-11 items-center gap-1 rounded-[var(--radius-sm)] px-2 text-compact font-semibold text-[var(--color-foreground)] hover:bg-[var(--color-surface-hover)] md:min-h-8"
    >
      {t("actionLog.detailsButton")}
      <ChevronDown aria-hidden="true" className={`size-3.5 ${expanded ? "rotate-180" : ""}`} />
    </Button>
  );
}

function RowDetailsRow({
  row,
  timeZone,
  detailId,
}: ActionLogEntryProps & { readonly detailId: string }) {
  const t = useTranslations("adminOps");
  return (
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
  );
}

export function ActionLogRow({
  row,
  userName,
  targetName,
  timeZone,
}: ActionLogEntryProps): JSX.Element {
  const locale = useAppLocale();
  const [expanded, setExpanded] = useState(false);
  const detailId = useId();
  const toggle = () => {
    setExpanded((current) => !current);
  };

  return (
    <Fragment>
      <TableRow className="hover:bg-[var(--color-surface-hover)]">
        <TableCell className="whitespace-nowrap text-[var(--color-muted-foreground)]">
          {formatTimestamp(row.createdAt, locale, timeZone)}
        </TableCell>
        <UserCell row={row} userName={userName} />
        <ProcedureCell row={row} targetName={targetName} />
        <StatusCell row={row} />
        <TableCell className="text-right" stickyEnd>
          <RowToggleButton expanded={expanded} detailId={detailId} onToggle={toggle} />
        </TableCell>
      </TableRow>
      {expanded ? <RowDetailsRow row={row} timeZone={timeZone} detailId={detailId} /> : null}
    </Fragment>
  );
}

function CardActor({ row, userName }: Pick<ActionLogEntryProps, "row" | "userName">) {
  const common = useTranslations("common");
  const locale = useAppLocale();
  return (
    <>
      <span
        className={`break-words text-compact text-[var(--color-foreground)]${userName ? " font-medium" : ""}`}
      >
        {actorLabel(row.userId, userName, locale)}
      </span>
      <span className="text-xs text-[var(--color-muted-foreground)]">
        {row.role ? common(`roles.${row.role}`) : "-"}
      </span>
    </>
  );
}

function CardSummary({
  row,
  userName,
  targetName,
  timeZone,
  expanded,
}: ActionLogEntryProps & { readonly expanded: boolean }) {
  const t = useTranslations("adminOps");
  const locale = useAppLocale();
  return (
    <>
      <span className="flex flex-wrap items-start justify-between gap-2">
        <span className="text-compact text-[var(--color-muted-foreground)]">
          {formatTimestamp(row.createdAt, locale, timeZone)}
        </span>
        <StatusBadge row={row} />
      </span>
      <span className="text-sm font-semibold text-[var(--color-foreground)]">
        {procedureLabel(row.procedure, locale)}
      </span>
      <AffectedUser targetName={targetName} />
      <CardActor row={row} userName={userName} />
      <span className="inline-flex items-center gap-1 text-compact font-semibold text-[var(--color-foreground)]">
        {t("actionLog.detailsButton")}
        <ChevronDown aria-hidden="true" className={`size-3.5 ${expanded ? "rotate-180" : ""}`} />
      </span>
    </>
  );
}

function CardDetails({
  row,
  timeZone,
  detailId,
}: ActionLogEntryProps & { readonly detailId: string }) {
  const t = useTranslations("adminOps");
  return (
    <div
      id={detailId}
      role="region"
      aria-label={t("actionLog.detailsRegionAria", { id: row.id })}
      className="border-t border-[var(--color-border)] p-4"
    >
      <ActionLogDetails row={row} timeZone={timeZone} />
    </div>
  );
}

export function ActionLogCard(props: ActionLogEntryProps): JSX.Element {
  const { row, timeZone } = props;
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
        <CardSummary {...props} expanded={expanded} />
      </Button>
      {expanded ? <CardDetails row={row} timeZone={timeZone} detailId={detailId} /> : null}
    </li>
  );
}
