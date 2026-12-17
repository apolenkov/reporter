"use client";

import type { Role } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Card, CardContent, CardHeader } from "@weeklyreport/ui/components/ui/card";
import Link from "next/link";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";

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
      className="flex min-h-screen items-center justify-center bg-background px-6"
    >
      <Card className="max-w-md">
        <CardHeader>
          <h1 className="leading-none font-semibold">{t("forbidden.title")}</h1>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {/* C5224: an empty list has no role to name, and the sentence read
                "available to the  role only". */}
            {requiredRoles.length > 0
              ? t("forbidden.bodyWithRoles", { roles: rolesLabel })
              : t("forbidden.bodyNoRoles")}
          </p>
          <Button asChild>
            <Link href={homeHref}>{t("forbidden.goHome")}</Link>
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
