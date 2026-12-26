"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import { WholeWords } from "../../../../../shared/ui/layout/whole-words";
import type { AdminTab, AdminTabGroupId } from "../../../model/admin-tab-dependencies";

export function AdminPageHeading(): JSX.Element {
  const t = useTranslations("adminCore");
  return (
    <h1 className="font-[family-name:var(--font-sans)] text-2xl font-semibold tracking-tight text-[var(--color-brand-green)]">
      <WholeWords text={t("shell.title")} />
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

/** Name of a group of sections, shared by the strip and the compact menu. */
export function AdminTabGroupLabel({
  id,
  group,
}: {
  readonly id: string;
  readonly group: AdminTabGroupId;
}): JSX.Element {
  const t = useTranslations("adminCore");
  return (
    <span
      id={id}
      className="block px-3 pb-1 text-xs font-medium text-[var(--color-muted-foreground)]"
    >
      {t(`tabGroups.${group}`)}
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
  const t = useTranslations("nav");
  return t(`adminTabs.${tab}`) || canonicalLabel;
}
