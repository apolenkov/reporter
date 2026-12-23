"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { Search } from "lucide-react";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { useIsMac } from "../../../shared/hooks/browser/use-is-mac";
import { requestQuickJump } from "../../../shared/lib/keyboard/keyboard-events";
import { ariaKeyshortcuts, formatShortcut } from "../../../shared/lib/keyboard/shortcut-registry";
import { HintTooltip } from "../../../shared/ui/report-shell/reason-tooltip";

interface EntryProps {
  readonly label: string;
  readonly keys: string;
  readonly onOpen: () => void;
}

function RailEntry({ label, keys, onOpen }: EntryProps) {
  return (
    <HintTooltip content={`${label} · ${keys}`}>
      <Button
        variant="outline"
        size="icon-sm"
        type="button"
        aria-label={label}
        aria-keyshortcuts={ariaKeyshortcuts("quickJump")}
        className="border-[var(--color-input)] bg-[var(--color-card)] hover:border-[var(--color-brand-accent)]"
        onClick={onOpen}
      >
        <Search className="size-4" aria-hidden="true" />
      </Button>
    </HintTooltip>
  );
}

function MenuEntry({ label, keys, onOpen }: EntryProps) {
  return (
    <Button
      variant="bare"
      type="button"
      className="mx-2 flex min-h-11 items-center justify-between gap-2 rounded-md px-3 text-sm font-medium text-[var(--color-foreground)] hover:bg-[var(--color-muted)]"
      onClick={onOpen}
    >
      <span>{label}</span>
      <kbd className="rounded border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-1.5 py-0.5 font-mono text-xs text-[var(--color-muted-foreground)]">
        {keys}
      </kbd>
    </Button>
  );
}

// Visible way into the palette: the hamburger menu on compact screens and the
// header rail on wide screens, so a phone can open it without a keyboard. The
// rail shows an icon only: a wide label would cover the page links of the header.
export function QuickJumpNavEntry({
  variant,
  onOpen = requestQuickJump,
}: {
  readonly variant: "menu" | "rail";
  readonly onOpen?: (() => void) | undefined;
}): JSX.Element {
  const t = useTranslations("keyboard");
  const isMac = useIsMac();
  const Entry = variant === "rail" ? RailEntry : MenuEntry;
  return (
    <Entry label={t("quickJump.open")} keys={formatShortcut("quickJump", isMac)} onOpen={onOpen} />
  );
}
