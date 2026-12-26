"use client";

import { type Role, shortNameFromName } from "@weeklyreport/shared";
import Link from "next/link";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { HintTooltip } from "../report-shell/reason-tooltip";
import { getLogoHref } from "./nav-active";

function IdentityLine({
  role,
  userName,
  department,
}: {
  readonly role: Role;
  readonly userName: string;
  readonly department: string;
}) {
  const t = useTranslations("common");
  const roleLabel = t(`roles.${role}`);
  const identity = [userName, roleLabel, department].filter(Boolean).join(" · ");
  // The department comes last: it is the part to cut when the line is short.
  return (
    <HintTooltip content={identity} onlyWhenClipped>
      <p
        className="min-w-0 text-xs font-semibold text-[var(--color-muted-foreground)] [overflow-wrap:anywhere] xl:truncate"
        data-testid="nav-identity"
      >
        <span className="text-[var(--color-foreground)]">{shortNameFromName(userName)}</span>
        {` · ${roleLabel}`}
        {/* Below `xl` the department is hidden. `max-xl` hides it directly:
            `xl:not-sr-only` would also reset white-space on this span, and the
            truncated identity would wrap again and grow the header row. */}
        {department && <span className="max-xl:sr-only">{` · ${department}`}</span>}
      </p>
    </HintTooltip>
  );
}

function BrandHomeLink({ role }: { readonly role: Role | null }) {
  const site = useTranslations("site");
  const nav = useTranslations("nav");
  return (
    <Link
      href={role ? getLogoHref(role) : "/"}
      className="inline-flex min-h-6 max-w-full items-center self-start whitespace-nowrap rounded-sm text-sm font-bold tracking-wide text-[var(--color-brand-accent)]"
    >
      {site("brand.name")} <span className="sr-only">— {nav("brand.home")}</span>
    </Link>
  );
}

export function NavBrand({
  role,
  userName,
  department,
  sessionLoading,
  appearance = "default",
}: {
  readonly role: Role | null;
  readonly userName: string | null;
  readonly department: string;
  readonly sessionLoading: boolean;
  readonly appearance?: "default" | "quiet" | undefined;
}): JSX.Element {
  // min-w-0 lets the identity shrink; the header row reserves the height.
  return (
    <div className="flex min-w-0 flex-col justify-center gap-1.5">
      <BrandHomeLink role={role} />
      {/* The quiet header keeps one row: the name moves to the menu button. */}
      {appearance === "default" && sessionLoading && (
        <div
          className="my-0.5 h-3 w-32 max-w-full rounded bg-[var(--color-muted)]/40"
          aria-hidden="true"
        />
      )}
      {appearance === "default" && role !== null && userName !== null && (
        <IdentityLine role={role} userName={userName} department={department} />
      )}
    </div>
  );
}
