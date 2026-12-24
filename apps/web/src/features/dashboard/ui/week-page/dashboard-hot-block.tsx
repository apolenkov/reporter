import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useOrganizationTimeZone } from "../../../../shared/lib/auth/session-provider";
import type { BlockedAtRiskItem } from "../../model/dashboard";
import { BlockedAtRiskTable } from "../blocked-at-risk-table";
import {
  DashboardSourceSlot,
  type DashboardSourceState,
} from "../dashboard-source-slot/dashboard-source-slot";
import { ReopenRequestsCard } from "../reopen-requests-card/reopen-requests-card";
import { HOT_HEADER_CLASS, HOT_TITLE_CLASS } from "./dashboard-hot-classes";

interface DashboardHotBlockProps {
  readonly items: readonly BlockedAtRiskItem[] | undefined;
  readonly source: DashboardSourceState;
  readonly expanded?: boolean | undefined;
  readonly onExpandedChange?: ((expanded: boolean) => void) | undefined;
}

function HotEscalations({ items, source, expanded, onExpandedChange }: DashboardHotBlockProps) {
  const t = useTranslations("headDashboard");
  return (
    <DashboardSourceSlot
      kind="blocked"
      ready={items !== undefined}
      source={source}
      title={t("panels.escalations")}
    >
      {items ? (
        <BlockedAtRiskTable items={items} expanded={expanded} onExpandedChange={onExpandedChange} />
      ) : null}
    </DashboardSourceSlot>
  );
}

/** Risks and return requests in one card; with neither, the card is not shown. */
export function DashboardHotBlock({
  items,
  source,
  expanded,
  onExpandedChange,
}: DashboardHotBlockProps): JSX.Element {
  const t = useTranslations("headDashboard");
  const timeZone = useOrganizationTimeZone();
  return (
    <div className="@container rounded-[var(--radius)] border border-[var(--color-border-subtle)] bg-[var(--color-card)] px-3.5 pb-1 not-has-[li,[role=status],[role=alert]]:hidden md:px-5">
      {items && items.length > 0 ? null : (
        <div className={HOT_HEADER_CLASS}>
          <h2 className={HOT_TITLE_CLASS}>{t("hot.title")}</h2>
        </div>
      )}
      <HotEscalations
        items={items}
        source={source}
        expanded={expanded}
        onExpandedChange={onExpandedChange}
      />
      <ReopenRequestsCard timeZone={timeZone} />
    </div>
  );
}
