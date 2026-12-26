"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";

export function ResetCatalogFilters({ onReset }: { readonly onReset: () => void }): JSX.Element {
  const t = useTranslations("adminOps");
  return (
    <Button type="button" variant="outline" onClick={onReset}>
      {t("actionLog.resetFilters")}
    </Button>
  );
}
