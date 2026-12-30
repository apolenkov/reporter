"use client";

import Link from "next/link";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { NavLinkMarkBadge } from "./nav-links/nav-link-mark";
import { type ActiveNavLink, LEAD_REPORT_ROUTE } from "./nav-links/nav-links";

function DesktopNavLink({ link }: { readonly link: ActiveNavLink }) {
  const t = useTranslations("nav");
  const look = link.active
    ? "font-bold text-[var(--color-foreground)]"
    : "font-medium text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]";
  return (
    <Link
      href={link.href}
      scroll={false}
      title={link.titleKey ? t(link.titleKey) : undefined}
      className={`inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-sm px-2 text-compact transition-colors ${look}`}
      aria-current={link.active ? "page" : undefined}
    >
      {t(link.labelKey)}
      {link.href === LEAD_REPORT_ROUTE && (
        // Reserve late notices before the first label, outside the gaps between links.
        <span
          data-return-slot
          className="order-first inline-flex w-12 shrink-0 items-center justify-end"
        >
          {link.mark ? <NavLinkMarkBadge mark={link.mark} /> : null}
        </span>
      )}
    </Link>
  );
}

// The strip needs about 53rem beside the identity and the actions; below xl the
// Menu button takes over.
export function DesktopNav({ links }: { readonly links: readonly ActiveNavLink[] }): JSX.Element {
  const t = useTranslations("nav");
  return (
    <nav aria-label={t("menu.mainNavigation")} className="hidden xl:flex xl:items-center xl:gap-2">
      {links.map((link) => (
        <DesktopNavLink key={link.href} link={link} />
      ))}
    </nav>
  );
}
