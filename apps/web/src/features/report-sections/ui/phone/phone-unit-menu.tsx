"use client";

import { DropdownMenuLabel } from "@weeklyreport/ui/components/ui/dropdown-menu";
import { CircleAlert, Info, MessageSquare, Pencil } from "lucide-react";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { statusLabel } from "../../../../shared/lib/status/status-presentation";
import type { ReportHealthUnit } from "../../model/lead-submit-readiness/report-health-pulse";
import type { StatusOverviewUnit } from "../../model/status-overview-next-step/status-overview";
import type { OpenHealthDetail } from "../overview-week-grid/report-health-pulse";
import type { ItemHandlers } from "../status-overview-inline-item-editor/status-overview-item-handlers";
import { PhoneMenu, PhoneMenuItem, PhoneMenuList } from "./phone-menu";

export interface PhoneUnitActions {
  readonly unit: StatusOverviewUnit;
  readonly editable?: boolean | undefined;
  readonly health?: ReportHealthUnit | undefined;
  readonly onInspect: OpenHealthDetail;
  readonly onAddRecord?: ItemHandlers["onAddRecord"];
  readonly onEditFields?: ((opener: HTMLButtonElement | null) => void) | undefined;
}

interface MenuLinesProps {
  readonly row: PhoneUnitActions;
}

function AddRecordItems({ row }: MenuLinesProps) {
  const { unit, onAddRecord } = row;
  const t = useTranslations("leadOverview");
  if (!row.editable || unit.historical || !onAddRecord) return null;
  const add = (kind: "risk" | "decision") => {
    onAddRecord({ kind, unitKind: unit.kind, unitId: unit.id });
  };
  return (
    <>
      <PhoneMenuItem
        act={() => {
          add("risk");
        }}
      >
        <CircleAlert aria-hidden="true" />
        {t("ph.addRisk")}
      </PhoneMenuItem>
      <PhoneMenuItem
        act={() => {
          add("decision");
        }}
      >
        <MessageSquare aria-hidden="true" />
        {t("ph.addDecision")}
      </PhoneMenuItem>
    </>
  );
}

function StatusHint({ row }: MenuLinesProps) {
  const t = useTranslations("leadOverview");
  const health = row.health;
  if (row.editable && health?.status === "empty") return t("ph.emptyRiskHint");
  const cause = health?.risks.find(
    (risk) => risk.severity === health.status && risk.impact.trim() && risk.mitigation.trim(),
  );
  return cause ? t("ph.reasonRisk", { risk: cause.description }) : t("ph.statusHint");
}

function StatusNote({ row }: MenuLinesProps) {
  const t = useTranslations("leadOverview");
  const locale = useAppLocale();
  const signal = row.health?.status ?? row.unit.status;
  const status = statusLabel(signal, "screen", locale);
  return (
    <DropdownMenuLabel className="grid gap-0.5">
      {signal === "empty" ? status : t("ph.status", { status })}
      <span className="min-w-0 text-xs font-normal wrap-anywhere text-muted-foreground">
        <StatusHint row={row} />
      </span>
    </DropdownMenuLabel>
  );
}

// A reader has no risks form in the card: the reasons of the status open on demand.
function StatusDetails({ row }: MenuLinesProps) {
  const { unit, health, editable, onInspect } = row;
  const t = useTranslations("leadOverview");
  if (editable || !health) return null;
  return (
    <PhoneMenuItem
      act={(opener) => {
        if (opener) onInspect(unit.key, opener);
      }}
    >
      <Info aria-hidden="true" />
      {t("ph.statusDetails")}
    </PhoneMenuItem>
  );
}

/** What the wide card shows as buttons in its header: the status, a new risk, a new decision. */
export function PhoneUnitMenu({ row }: { readonly row: PhoneUnitActions }): JSX.Element {
  const { unit, onEditFields } = row;
  const t = useTranslations("leadOverview");
  return (
    <PhoneMenu
      data-overview-focus={`add-risk:${unit.key}`}
      aria-label={t("ph.actions", { name: unit.name })}
    >
      <PhoneMenuList>
        <StatusNote row={row} />
        <AddRecordItems row={row} />
        {onEditFields ? (
          <PhoneMenuItem act={onEditFields}>
            <Pencil aria-hidden="true" />
            {t("ph.editFields")}
          </PhoneMenuItem>
        ) : null}
        <StatusDetails row={row} />
      </PhoneMenuList>
    </PhoneMenu>
  );
}
