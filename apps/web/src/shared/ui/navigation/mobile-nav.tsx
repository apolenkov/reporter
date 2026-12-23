"use client";

import type { Role } from "@weeklyreport/shared";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@weeklyreport/ui/components/ui/sheet/sheet";
import { Menu } from "lucide-react";
import { type JSX, useRef, useState } from "react";

import { QuickJumpNavEntry } from "../../../features/keyboard-commands";
import { LocaleSwitcher } from "../../../i18n/locale-switcher";
import { useTranslations } from "../../../i18n/provider";
import { ThemeGroup } from "../../../theme/theme-switcher";
import { requestQuickJump } from "../../lib/keyboard/keyboard-events";
import { HintTooltip } from "../../ui/report-shell/reason-tooltip";
import { MobileNavLinks } from "./mobile-nav-links";
import type { ActiveNavLink } from "./nav-links/nav-links";
import { NavLogoutButton } from "./nav-links/nav-logout-button";

interface MobileNavProps {
  readonly links: readonly ActiveNavLink[];
  readonly role: Role;
  readonly initials: string;
  readonly userName: string;
  readonly department: string;
}

function MenuIdentity({ role, initials, userName, department }: Omit<MobileNavProps, "links">) {
  const t = useTranslations("common");
  return (
    <div className="flex items-center gap-3 px-4" data-testid="menu-identity">
      <span
        className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[var(--color-brand-accent)] text-xs font-bold text-[var(--color-primary-foreground)]"
        aria-hidden="true"
      >
        {initials}
      </span>
      <div className="min-w-0 [overflow-wrap:anywhere] hyphens-auto">
        <p className="text-sm font-semibold text-[var(--color-foreground)]">{userName}</p>
        <p className="text-xs text-[var(--color-muted-foreground)]">
          {[t(`roles.${role}`), department].filter(Boolean).join(" · ")}
        </p>
      </div>
    </div>
  );
}

export function MobileNav({ links, ...identity }: MobileNavProps): JSX.Element {
  const t = useTranslations("nav");
  const [open, setOpen] = useState(false);
  const quickJumpRef = useRef(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <HintTooltip content={t("menu.title")} openOnClick={false}>
        <SheetTrigger
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-pill)] border border-[var(--color-input)] bg-[var(--color-card)] text-[var(--color-foreground)] transition-colors hover:border-[var(--color-brand-accent)] xl:hidden"
          aria-label={t("menu.open")}
        >
          <Menu size={20} aria-hidden="true" />
        </SheetTrigger>
      </HintTooltip>
      <SheetContent
        side="right"
        className="w-80 max-w-[calc(100vw-2rem)] pb-4"
        aria-describedby={undefined}
        onCloseAutoFocus={() => {
          // Opened once the menu gives focus back, so the palette returns it there too.
          if (quickJumpRef.current) requestQuickJump();
          quickJumpRef.current = false;
        }}
      >
        <SheetHeader className="border-b border-[var(--color-border)]">
          <SheetTitle>{t("menu.title")}</SheetTitle>
        </SheetHeader>
        <MenuIdentity {...identity} />
        <QuickJumpNavEntry
          variant="menu"
          onOpen={() => {
            quickJumpRef.current = true;
            setOpen(false);
          }}
        />
        <MobileNavLinks links={links} onNavigate={() => setOpen(false)} />
        <div className="mt-auto flex w-full flex-col items-start gap-3 border-t border-[var(--color-border)] px-4 pt-4">
          <ThemeGroup />
          <LocaleSwitcher />
          <NavLogoutButton labelled />
        </div>
      </SheetContent>
    </Sheet>
  );
}
