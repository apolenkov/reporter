"use client";

import { type Role, shortNameFromName } from "@weeklyreport/shared";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@weeklyreport/ui/components/ui/sheet/sheet";
import { Ellipsis, Menu } from "lucide-react";
import { type JSX, type MouseEvent, useRef, useState } from "react";

import { QuickJumpNavEntry } from "../../../features/keyboard-commands";
import { LocaleSwitcher } from "../../../i18n/locale-switcher";
import { useTranslations } from "../../../i18n/provider";
import { ThemeGroup } from "../../../theme/theme-switcher";
import { useHydratedClient } from "../../hooks/browser/use-hydrated-client";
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
  readonly appearance?: "default" | "quiet" | undefined;
}

function MenuIdentity({
  role,
  initials,
  userName,
  department,
}: Omit<MobileNavProps, "links" | "appearance">) {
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

// The quiet header opens the same menu from the lead's name on a wide screen and
// from the Menu button below it.
const MENU_TITLE = "menu.title";

function QuietTriggers({
  userName,
  open,
  onOpen,
}: {
  readonly userName: string;
  readonly open: boolean;
  readonly onOpen: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  const t = useTranslations("nav");
  const hydrated = useHydratedClient();
  return (
    <>
      <button
        type="button"
        // Until the page script works the press would be lost.
        disabled={!hydrated}
        className="hidden min-h-11 min-w-0 items-center gap-1.5 rounded-sm px-2 text-compact font-medium text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)] xl:inline-flex"
        aria-haspopup="dialog"
        aria-expanded={open}
        data-testid="nav-identity"
        onClick={onOpen}
      >
        <span className="truncate">{shortNameFromName(userName)}</span>
        <span className="sr-only">{` — ${t(MENU_TITLE)}`}</span>
        <Ellipsis
          size={18}
          className="shrink-0"
          aria-hidden="true"
          data-testid="nav-identity-more"
        />
      </button>
      <HintTooltip content={t(MENU_TITLE)} openOnClick={false}>
        <button
          type="button"
          disabled={!hydrated}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-sm text-[var(--color-foreground)] xl:hidden"
          aria-label={t("menu.open")}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={onOpen}
        >
          <Menu size={20} aria-hidden="true" />
        </button>
      </HintTooltip>
    </>
  );
}

function DefaultTrigger() {
  const t = useTranslations("nav");
  const hydrated = useHydratedClient();
  return (
    <HintTooltip content={t(MENU_TITLE)} openOnClick={false}>
      <SheetTrigger
        disabled={!hydrated}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-pill)] border border-[var(--color-input)] bg-[var(--color-card)] text-[var(--color-foreground)] transition-colors hover:border-[var(--color-brand-accent)] xl:hidden"
        aria-label={t("menu.open")}
      >
        <Menu size={20} aria-hidden="true" />
      </SheetTrigger>
    </HintTooltip>
  );
}

export function MobileNav({
  links,
  appearance = "default",
  ...identity
}: MobileNavProps): JSX.Element {
  const t = useTranslations("nav");
  const [open, setOpen] = useState(false);
  const quickJumpRef = useRef(false);
  // Set only by the quiet triggers: the sheet knows a single trigger of its own.
  const openerRef = useRef<HTMLButtonElement | null>(null);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      {appearance === "quiet" ? (
        <QuietTriggers
          userName={identity.userName}
          open={open}
          onOpen={(event) => {
            openerRef.current = event.currentTarget;
            setOpen(true);
          }}
        />
      ) : (
        <DefaultTrigger />
      )}
      <SheetContent
        side="right"
        className="w-80 max-w-[calc(100vw-2rem)] pb-4"
        aria-describedby={undefined}
        onCloseAutoFocus={(event) => {
          if (openerRef.current !== null) {
            event.preventDefault();
            openerRef.current.focus();
          }
          // Opened once the menu gives focus back, so the palette returns it there too.
          if (quickJumpRef.current) requestQuickJump();
          quickJumpRef.current = false;
        }}
      >
        <SheetHeader className="border-b border-[var(--color-border)]">
          <SheetTitle>{t(MENU_TITLE)}</SheetTitle>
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
