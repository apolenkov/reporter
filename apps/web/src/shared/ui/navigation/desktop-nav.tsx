"use client";

import Link from "next/link";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { NavIcon } from "./nav-icon";
import { NavLinkMarkBadge } from "./nav-links/nav-link-mark";
import type { ActiveNavLink } from "./nav-links/nav-links";

// The strip needs about 53rem beside the identity and the actions; below xl the
// Menu button takes over.
export function DesktopNav({ links }: { readonly links: readonly ActiveNavLink[] }): JSX.Element {
  const t = useTranslations("nav");
  return (
    <nav
      aria-label={t("menu.mainNavigation")}
      className="hidden xl:flex xl:items-center xl:gap-0.5"
    >
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          scroll={false}
          title={link.titleKey ? t(link.titleKey) : undefined}
          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-pill)] px-2.5 py-1.5 text-compact transition-colors ${
            link.active
              ? "bg-[var(--color-success)] font-semibold text-[var(--color-brand-accent)]"
              : "font-medium text-[var(--color-muted-foreground)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-foreground)]"
          }`}
          aria-current={link.active ? "page" : undefined}
        >
          <NavIcon href={link.href} />
          {t(link.labelKey)}
          {link.mark ? <NavLinkMarkBadge mark={link.mark} /> : null}
        </Link>
      ))}
    </nav>
  );
}
