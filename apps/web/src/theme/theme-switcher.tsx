"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@weeklyreport/ui/components/ui/dropdown-menu";
import { Check, type LucideIcon, Monitor, Moon, Sun } from "lucide-react";
import { type JSX, useId } from "react";

import { useTranslations } from "../i18n/provider";
import { HintTooltip } from "../shared/ui/report-shell/reason-tooltip";
import { type AppTheme, THEMES } from "./config";
import { useAppTheme, useSetAppTheme } from "./provider";

const THEME_LABEL_KEYS = {
  system: "theme.system",
  light: "theme.light",
  dark: "theme.dark",
} as const satisfies Record<AppTheme, string>;

const THEME_ICONS: Readonly<Record<AppTheme, LucideIcon>> = {
  system: Monitor,
  light: Sun,
  dark: Moon,
};

// Native buttons keep Tab/Enter/Space behaviour. In the header menu the three
// choices are radio-like items; in the mobile sheet they are a labelled group
// of 44px targets with the pressed state and a check mark.
export function ThemeMenu(): JSX.Element {
  const t = useTranslations("common");
  const theme = useAppTheme();
  const setTheme = useSetAppTheme();
  const label = t("theme.label");
  const CurrentIcon = THEME_ICONS[theme];
  return (
    <DropdownMenu>
      <HintTooltip content={label} openOnClick={false}>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label={label}
            className="border-[var(--color-input)] bg-[var(--color-card)] hover:border-[var(--color-brand-accent)]"
          >
            <CurrentIcon className="size-4" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
      </HintTooltip>
      <DropdownMenuContent align="end">
        {THEMES.map((choice) => {
          const active = choice === theme;
          const Icon = THEME_ICONS[choice];
          return (
            <DropdownMenuItem
              key={choice}
              role="menuitemradio"
              aria-checked={active}
              onSelect={() => {
                setTheme(choice);
              }}
              className="min-h-11 gap-2"
            >
              <Icon className="size-4" aria-hidden="true" />
              <span className="flex-1">{t(THEME_LABEL_KEYS[choice])}</span>
              {active ? <Check className="size-4" aria-hidden="true" /> : null}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ThemeGroup(): JSX.Element {
  const t = useTranslations("common");
  const theme = useAppTheme();
  const setTheme = useSetAppTheme();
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
        {THEMES.map((choice) => {
          const active = choice === theme;
          return (
            <Button
              key={choice}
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
        })}
      </div>
    </div>
  );
}
