"use client";

import Link from "next/link";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { NavIcon } from "./nav-icon";
import { NavLinkMarkBadge } from "./nav-links/nav-link-mark";
import type { ActiveNavLink } from "./nav-links/nav-links";

function MobileNavLink({
  link,
  onNavigate,
}: {
  readonly link: ActiveNavLink;
  readonly onNavigate: () => void;
}) {
  const t = useTranslations("nav");
  return (
    <Link
      href={link.href}
      scroll={false}
      onClick={onNavigate}
      className={`flex min-h-11 items-center gap-2 rounded-md px-3 text-sm font-medium transition-colors ${
        link.active
          ? "bg-[var(--color-toggle-active)] text-[var(--color-primary-foreground)]"
          : "text-[var(--color-foreground)] hover:bg-[var(--color-muted)]"
      }`}
      aria-current={link.active ? "page" : undefined}
    >
      <NavIcon href={link.href} />
      {t(link.labelKey)}
      {link.mark ? <NavLinkMarkBadge mark={link.mark} /> : null}
    </Link>
  );
}

export function MobileNavLinks({
  links,
  onNavigate,
}: {
  readonly links: readonly ActiveNavLink[];
  readonly onNavigate: () => void;
}): JSX.Element {
  const t = useTranslations("nav");
  return (
    <nav aria-label={t("menu.mobileNavigation")} className="flex flex-col px-2">
      {links.map((link) => (
        <MobileNavLink key={link.href} link={link} onNavigate={onNavigate} />
      ))}
    </nav>
  );
}
