"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { Check } from "lucide-react";
import { type JSX, useId } from "react";

import { useTranslations } from "../i18n/provider";
import { type AppTheme, THEMES } from "./config";
import { useAppTheme, useSetAppTheme } from "./provider";

const THEME_LABEL_KEYS = {
  system: "theme.system",
  light: "theme.light",
  dark: "theme.dark",
} as const satisfies Record<AppTheme, string>;

function ThemeOption({ choice }: { readonly choice: AppTheme }) {
  const t = useTranslations("common");
  const active = choice === useAppTheme();
  const setTheme = useSetAppTheme();
  return (
    <Button
      type="button"
      variant="bare"
      aria-pressed={active}
      data-theme-option={choice}
      onClick={() => {
        setTheme(choice);
      }}
      className={`inline-flex min-h-11 max-w-full items-center justify-center gap-1.5 rounded-[var(--radius-pill)] border px-3 py-2 text-compact font-semibold transition-colors [overflow-wrap:anywhere] ${
        active
          ? "border-[var(--color-brand-accent)] bg-[var(--color-success)] text-[var(--color-primary)]"
          : "border-[var(--color-input)] bg-[var(--color-card)] text-[var(--color-muted-foreground)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-foreground)]"
      }`}
    >
      {active ? <Check className="size-4 shrink-0" aria-hidden="true" /> : null}
      {t(THEME_LABEL_KEYS[choice])}
    </Button>
  );
}

export function ThemeGroup(): JSX.Element {
  const t = useTranslations("common");
  const label = t("theme.label");
  const labelId = useId();
  return (
    <div className="flex w-full min-w-0 max-w-full flex-col gap-2" data-testid="theme-switcher">
      <span id={labelId} className="text-compact font-semibold text-[var(--color-foreground)]">
        {label}
      </span>
      <div
        role="group"
        aria-labelledby={labelId}
        className="flex min-w-0 max-w-full flex-wrap items-center gap-2"
      >
        {THEMES.map((choice) => (
          <ThemeOption key={choice} choice={choice} />
        ))}
      </div>
    </div>
  );
}
