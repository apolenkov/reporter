"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import { type AppLocale, LOCALES } from "./config";
import { useAppLocale, useSetAppLocale, useTranslations } from "./provider";

function LocaleButton({ code, label }: { readonly code: AppLocale; readonly label: string }) {
  const active = code === useAppLocale();
  const setLocale = useSetAppLocale();
  return (
    <Button
      variant="bare"
      type="button"
      lang={code}
      aria-pressed={active}
      data-locale={code}
      onClick={() => {
        setLocale(code);
      }}
      className={`inline-flex h-full items-center rounded-[var(--radius-pill)] px-3 text-xs font-semibold transition-colors ${
        active
          ? "bg-[var(--color-success)] text-[var(--color-brand-accent)]"
          : "text-[var(--color-muted-foreground)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-foreground)]"
      }`}
    >
      {label}
    </Button>
  );
}

// The language and theme controls share the same height in the menu.
export function LocaleSwitcher(): JSX.Element {
  const t = useTranslations("common");
  const label = t("language.label");
  const labels = {
    ru: t("language.ru"),
    en: t("language.en"),
  } as const;
  return (
    <div
      role="group"
      aria-label={label}
      data-testid="locale-switcher"
      className="inline-flex h-11 shrink-0 items-center rounded-[var(--radius-pill)] bg-[var(--color-card)] inset-ring inset-ring-[var(--color-border)]"
    >
      {LOCALES.map((code) => (
        <LocaleButton key={code} code={code} label={labels[code]} />
      ))}
    </div>
  );
}
