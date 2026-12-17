"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import type { AdminTab } from "../../../model/admin-tab-dependencies";

export function AdminPageHeading(): JSX.Element {
  const t = useTranslations("adminCore");
  return (
    <h1 className="font-[family-name:var(--font-sans)] text-2xl font-semibold tracking-tight text-[var(--color-brand-green)]">
      {t("shell.title")}
    </h1>
  );
}

export function AdminTabsNavLabel({ id }: { readonly id: string }): JSX.Element {
  const t = useTranslations("adminCore");
  return (
    <span id={id} className="sr-only">
      {t("shell.tabsAria")}
    </span>
  );
}

export function AdminTabLabel({
  tab,
  canonicalLabel,
}: {
  readonly tab: AdminTab;
  readonly canonicalLabel: string;
}): string {
  const t = useTranslations("adminCore");
  return t(`tabs.${tab}`) || canonicalLabel;
}
