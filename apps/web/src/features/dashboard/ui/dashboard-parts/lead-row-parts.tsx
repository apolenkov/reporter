import type { DbRole } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { PersonName } from "../../../../shared/ui/layout/person-name";
import type { LeadInfo } from "../../model/dashboard";

const ROLE_KEY = {
  lead: "roles.lead",
  head: "roles.head",
  admin: "roles.admin",
  viewer: "roles.viewer",
} as const satisfies Record<DbRole, string>;

export function LeadIdentity({ lead }: { readonly lead: LeadInfo }): JSX.Element {
  const tc = useTranslations("common");
  return (
    <span className="min-w-0 flex-1 basis-[calc(100%-4rem)] break-words text-sm font-semibold text-[var(--color-foreground)]">
      <PersonName name={lead.name} />
      {lead.role === "lead" ? null : (
        <span className="block text-xs font-normal text-[var(--color-muted-foreground)]">
          {tc(ROLE_KEY[lead.role])}
        </span>
      )}
    </span>
  );
}
