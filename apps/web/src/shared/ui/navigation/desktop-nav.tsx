"use client";

import type { Role } from "@weeklyreport/shared";
import Link from "next/link";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { isActiveLink } from "./nav-active";
import { NavIcon } from "./nav-icon";
import type { NavLink } from "./nav-links/nav-links";

export function DesktopNav({
  links,
  pathname,
  role,
}: {
  readonly links: readonly NavLink[];
  readonly pathname: string;
  readonly role: Role | null;
}): JSX.Element {
  const t = useTranslations("nav");
  // whitespace-nowrap on each pill prevents wrapping when the right-rail
  // period+avatar squeeze the available width.
  return (
    <nav
      aria-label={t("menu.mainNavigation")}
      className="hidden sm:flex sm:items-center sm:gap-0.5"
    >
      {links.map((link) => {
        const active = isActiveLink(pathname, link.href, role);
        const title = link.titleKey ? t(link.titleKey) : undefined;
        return (
          <Link
            key={link.href}
            href={link.href}
            scroll={false}
            title={title}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-pill)] px-2.5 py-1.5 text-compact transition-colors ${
              active
                ? "bg-[var(--color-success)] font-semibold text-[var(--color-brand-accent)]"
                : "font-medium text-[var(--color-muted-foreground)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-foreground)]"
            }`}
            aria-current={active ? "page" : undefined}
          >
            <NavIcon href={link.href} />
            {t(link.labelKey)}
          </Link>
        );
      })}
    </nav>
  );
}
