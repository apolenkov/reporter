"use client";

import type { Role } from "@weeklyreport/shared";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@weeklyreport/ui/components/ui/dialog";
import { type JSX, useId } from "react";

import { useTranslations } from "../../../i18n/provider";
import {
  formatShortcut,
  type KeyboardScreen,
  shortcutsForScreen,
} from "../../../shared/lib/keyboard/shortcut-registry";

interface ShortcutsDialogProps {
  readonly open: boolean;
  readonly role: Role | null;
  readonly screen: KeyboardScreen;
  readonly isMac: boolean;
  readonly onClose: () => void;
}

function ShortcutRow({
  definition,
  isMac,
}: {
  readonly definition: ReturnType<typeof shortcutsForScreen>[number];
  readonly isMac: boolean;
}) {
  const t = useTranslations("keyboard");
  return (
    <li className="flex min-h-11 flex-wrap items-center justify-between gap-2 py-2 text-sm">
      <span className="min-w-0 break-words">{t(definition.labelKey)}</span>
      <kbd className="shrink-0 rounded border border-border bg-surface-muted px-2 py-1 font-mono text-xs text-foreground">
        {formatShortcut(definition.id, isMac)}
      </kbd>
    </li>
  );
}

function ShortcutList({
  shortcuts,
  isMac,
}: {
  readonly shortcuts: ReturnType<typeof shortcutsForScreen>;
  readonly isMac: boolean;
}) {
  return (
    <ul className="divide-y divide-border">
      {shortcuts.map((definition) => (
        <ShortcutRow key={definition.id} definition={definition} isMac={isMac} />
      ))}
    </ul>
  );
}

export function ShortcutsDialog({
  open,
  role,
  screen,
  isMac,
  onClose,
}: ShortcutsDialogProps): JSX.Element {
  const t = useTranslations("keyboard");
  const descriptionId = useId();
  const shortcuts = shortcutsForScreen(screen, role);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent size="sm" aria-describedby={descriptionId}>
        <DialogHeader>
          <DialogTitle>{t("shortcuts.title")}</DialogTitle>
          <DialogDescription id={descriptionId}>{t("shortcuts.description")}</DialogDescription>
        </DialogHeader>
        <DialogBody className="pb-5">
          <ShortcutList shortcuts={shortcuts} isMac={isMac} />
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
