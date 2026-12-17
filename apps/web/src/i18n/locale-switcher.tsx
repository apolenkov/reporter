"use client";

import type { JSX } from "react";

import { LOCALES } from "./config";
import { useAppLocale, useSetAppLocale, useTranslations } from "./provider";

// Native buttons keep Tab/Enter/Space keyboard behaviour; the 44 px height
// matches the touch target budget at the 390 px header layout.
export function LocaleSwitcher(): JSX.Element {
  const t = useTranslations("common");
  const locale = useAppLocale();
  const setLocale = useSetAppLocale();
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
      className="inline-flex h-11 shrink-0 items-center rounded-[var(--radius-pill)] border border-[var(--color-border)] bg-[var(--color-card)]"
    >
      {LOCALES.map((code) => {
        const active = code === locale;
        return (
          <button
            key={code}
            type="button"
            lang={code}
            aria-label={labels[code]}
            aria-pressed={active}
            data-locale={code}
            onClick={() => setLocale(code)}
            className={`inline-flex h-11 min-h-11 items-center rounded-[var(--radius-pill)] px-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] sm:px-2.5 ${
              active
                ? "bg-[var(--color-toggle-active)] text-[var(--color-on-dark)]"
                : "text-[var(--color-muted-foreground)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-foreground)]"
            }`}
          >
            {/* The phone header has no room for full names beside the user's name. */}
            <span className="uppercase sm:hidden">{code}</span>
            <span className="hidden sm:inline">{labels[code]}</span>
          </button>
        );
      })}
    </div>
  );
}
