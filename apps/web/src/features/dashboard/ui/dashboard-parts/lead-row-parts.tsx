import type { DbRole } from "@weeklyreport/shared";
import { Badge } from "@weeklyreport/ui/components/ui/badge";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import type { LeadInfo } from "../../model/dashboard";
import { leadStatusLabel, STATUS_CLASSES } from "../dashboard-source-slot/lead-row-format";
import { LeadAttentionBadges } from "./lead-attention-badges";

const ROLE_KEY = {
  lead: "roles.lead",
  head: "roles.head",
  admin: "roles.admin",
  viewer: "roles.viewer",
} as const satisfies Record<DbRole, string>;

export function LeadIdentity({ lead }: { readonly lead: LeadInfo }): JSX.Element {
  const tc = useTranslations("common");
  return (
    <div className="flex min-w-0 flex-1 basis-36 items-center gap-3">
      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--color-muted)] text-xs font-bold text-[var(--color-primary)]">
        {lead.initials}
      </span>
      <span className="min-w-0">
        <span className="block break-words font-semibold text-[var(--color-foreground)]">
          {lead.name}
        </span>
        {lead.role === "lead" ? null : (
          <span className="block truncate text-xs text-[var(--color-muted-foreground)]">
            {tc(ROLE_KEY[lead.role])}
          </span>
        )}
      </span>
    </div>
  );
}

export function LeadMarkedProductsNote({ count }: { readonly count: number }): JSX.Element | null {
  const tc = useTranslations("common");
  if (count === 0) return null;
  return (
    <span
      data-attention="marked-products"
      className="mt-0.5 block break-words text-xs font-medium text-[var(--color-foreground)]"
    >
      {tc("statuses.markedCount", { count })}
    </span>
  );
}

export function LeadStateBadges({ lead }: { readonly lead: LeadInfo }): JSX.Element {
  const locale = useAppLocale();
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5 max-sm:justify-start max-lg:justify-end">
      <Badge tone="plain" className={`whitespace-nowrap border ${STATUS_CLASSES[lead.status]}`}>
        {leadStatusLabel(lead.status, locale)}
      </Badge>
      {lead.status === "submitted" || lead.reviewState === "changes-requested" ? (
        <Badge
          tone="plain"
          className="whitespace-nowrap border border-[var(--color-border)] bg-[var(--color-surface-muted)] font-medium text-[var(--color-foreground)]"
        >
          {lead.reviewLabel}
        </Badge>
      ) : null}
      <LeadAttentionBadges lead={lead} />
    </div>
  );
}
