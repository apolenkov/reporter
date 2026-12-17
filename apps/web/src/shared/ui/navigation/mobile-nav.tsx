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
import { type JSX, useState } from "react";

import { useTranslations } from "../../../i18n/provider";
import { MobileNavLinks } from "./mobile-nav-links";
import type { NavLink } from "./nav-links/nav-links";
import { NAV_RAIL_BUTTON_CLASS } from "./nav-links/nav-logout-button";

export function MobileNav({
  links,
  pathname,
  role,
}: {
  readonly links: readonly NavLink[];
  readonly pathname: string;
  readonly role: Role | null;
}): JSX.Element {
  const t = useTranslations("nav");
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger
        className={`${NAV_RAIL_BUTTON_CLASS} sm:hidden`}
        aria-label={t("menu.open")}
        title={t("menu.title")}
      >
        <Menu size={16} aria-hidden="true" />
      </SheetTrigger>
      <SheetContent side="right" className="w-72 p-0">
        <SheetHeader className="border-b border-[var(--color-border)]">
          <SheetTitle>{t("menu.title")}</SheetTitle>
        </SheetHeader>
        <MobileNavLinks
          links={links}
          pathname={pathname}
          role={role}
          onNavigate={() => setOpen(false)}
        />
      </SheetContent>
    </Sheet>
  );
}
