"use client";

import type { Role } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { PageState } from "../feedback/page-state/page-state";

// Only requiredRoles is rendered — the viewer's own role is withheld so
// protected routes cannot be used to enumerate role state.
export interface ForbiddenPageProps {
  readonly requiredRoles: readonly Role[];
  readonly homeHref: string;
}

export function ForbiddenPage({ requiredRoles, homeHref }: ForbiddenPageProps): JSX.Element {
  const t = useTranslations("site");
  const tCommon = useTranslations("common");
  const rolesLabel = requiredRoles.map((role) => tCommon(`roles.${role}`)).join(t("forbidden.or"));
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex flex-1 items-center justify-center bg-background px-6"
    >
      <PageState
        title={t("forbidden.title")}
        // C5224: an empty list has no role to name, and the sentence read
        // "available to the  role only".
        description={
          requiredRoles.length > 0
            ? t("forbidden.bodyWithRoles", { roles: rolesLabel })
            : t("forbidden.bodyNoRoles")
        }
        links={[{ href: homeHref, label: t("forbidden.goHome") }]}
      />
    </main>
  );
}
