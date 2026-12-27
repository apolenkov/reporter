"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { useIsMac } from "../../../shared/hooks/browser/use-is-mac";
import { requestQuickJump } from "../../../shared/lib/keyboard/keyboard-events";
import { ariaKeyshortcuts, formatShortcut } from "../../../shared/lib/keyboard/shortcut-registry";

interface EntryProps {
  readonly label: string;
  readonly keys: string;
  readonly onOpen: () => void;
}

function MenuEntry({ label, keys, onOpen }: EntryProps) {
  return (
    <Button
      variant="bare"
      type="button"
      className="mx-2 flex min-h-11 items-center justify-between gap-2 rounded-md px-3 text-sm font-medium text-[var(--color-foreground)] hover:bg-[var(--color-muted)]"
      aria-keyshortcuts={ariaKeyshortcuts("quickJump")}
      onClick={onOpen}
    >
      <span>{label}</span>
      <kbd className="rounded border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-1.5 py-0.5 font-mono text-xs text-[var(--color-muted-foreground)]">
        {keys}
      </kbd>
    </Button>
  );
}

export function QuickJumpNavEntry({
  onOpen = requestQuickJump,
}: {
  readonly onOpen?: (() => void) | undefined;
}): JSX.Element {
  const t = useTranslations("keyboard");
  const isMac = useIsMac();
  return (
    <MenuEntry
      label={t("quickJump.open")}
      keys={formatShortcut("quickJump", isMac)}
      onOpen={onOpen}
    />
  );
}
