"use client";

import type { Role } from "@weeklyreport/shared";
import Link from "next/link";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { getLogoHref } from "./nav-active";

export function NavBrand({ role }: { readonly role: Role | null }): JSX.Element {
  const site = useTranslations("site");
  const nav = useTranslations("nav");
  return (
    <Link
      href={role ? getLogoHref(role) : "/"}
      className="inline-flex min-h-6 max-w-full items-center justify-self-start whitespace-nowrap rounded-sm text-sm font-bold tracking-wide text-[var(--color-brand-accent)]"
    >
      {site("brand.name")} <span className="sr-only">— {nav("brand.home")}</span>
    </Link>
  );
}
