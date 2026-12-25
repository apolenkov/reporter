"use client";

import Link from "next/link";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { NavIcon } from "./nav-icon";
import { NavLinkMarkBadge } from "./nav-links/nav-link-mark";
import type { ActiveNavLink } from "./nav-links/nav-links";

// Both header modes give the links one 44px row, so the menu keeps the same
// height and the same top edge under the header in each.
const LINK_BASE = "inline-flex min-h-11 items-center whitespace-nowrap";

const LINK_LOOK = {
  default: {
    base: "gap-1.5 rounded-[var(--radius-pill)] px-2.5 text-compact transition-colors",
    active: "bg-[var(--color-success)] font-semibold text-[var(--color-brand-accent)]",
    idle: "font-medium text-[var(--color-muted-foreground)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-foreground)]",
  },
  quiet: {
    base: "gap-1.5 rounded-sm px-2 text-compact transition-colors",
    active: "font-bold text-[var(--color-foreground)]",
    idle: "font-medium text-[var(--color-muted-foreground)] hover:text-[var(--color-foreground)]",
  },
} as const;

function DesktopNavLink({
  link,
  appearance,
}: {
  readonly link: ActiveNavLink;
  readonly appearance: "default" | "quiet";
}) {
  const t = useTranslations("nav");
  const look = LINK_LOOK[appearance];
  return (
    <Link
      href={link.href}
      scroll={false}
      title={link.titleKey ? t(link.titleKey) : undefined}
      className={`${LINK_BASE} ${look.base} ${link.active ? look.active : look.idle}`}
      aria-current={link.active ? "page" : undefined}
    >
      {appearance === "default" && <NavIcon href={link.href} />}
      {t(link.labelKey)}
      {link.mark ? <NavLinkMarkBadge mark={link.mark} /> : null}
    </Link>
  );
}

// The strip needs about 53rem beside the identity and the actions; below xl the
// Menu button takes over.
export function DesktopNav({
  links,
  appearance = "default",
}: {
  readonly links: readonly ActiveNavLink[];
  readonly appearance?: "default" | "quiet" | undefined;
}): JSX.Element {
  const t = useTranslations("nav");
  return (
    <nav
      aria-label={t("menu.mainNavigation")}
      className="hidden xl:flex xl:items-center xl:gap-0.5"
    >
      {links.map((link) => (
        <DesktopNavLink key={link.href} link={link} appearance={appearance} />
      ))}
    </nav>
  );
}
