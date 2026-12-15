"use client";

import { sessionRoleSchema } from "@weeklyreport/shared";
import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import type { JSX } from "react";

import { type LastRoleRecord } from "../shared/lib/auth/last-role";
import { DEV_EMAIL_FOR_ROLE, devLoginHref, ROLE_LABEL } from "./login-page-roles/login-page-roles";

const LOGIN_HAIRLINE_CLASSNAME = "border-[var(--color-border-warm)]";

// Reserve room for the last-session state while AUTH_STUB resolves it.
const STUB_CARD_CLASSNAME = `min-h-40 rounded-md border ${LOGIN_HAIRLINE_CLASSNAME} bg-[var(--color-surface-empty)] px-3 py-2.5 text-left`;

const PRIMARY_CTA_MIN_HEIGHT = "52px";

function RoleOptionsList() {
  return (
    <ul
      className="mt-2 grid grid-cols-2 gap-1.5"
      aria-label="Sign in as"
      data-testid="last-role-switcher"
    >
      {sessionRoleSchema.options.map((role) => (
        <li key={role}>
          <a
            href={devLoginHref(role, DEV_EMAIL_FOR_ROLE[role])}
            className={`flex min-h-11 items-center justify-center rounded border ${LOGIN_HAIRLINE_CLASSNAME} bg-[var(--color-card)] px-2 py-1.5 text-center text-sm font-semibold text-[var(--color-foreground)] transition-colors hover:border-[var(--color-brand-accent)] hover:text-[var(--color-brand-accent)]`}
            data-testid={`last-role-option-${role}`}
          >
            {ROLE_LABEL[role]}
          </a>
        </li>
      ))}
    </ul>
  );
}

interface PrimaryCtaProps {
  readonly authStub: boolean;
  readonly lastRole: LastRoleRecord | null;
  readonly ssoHref: string;
}

function primaryCtaHref(
  authStub: boolean,
  lastRole: LastRoleRecord | null,
  ssoHref: string,
): string {
  if (!authStub) return ssoHref;
  if (lastRole) return devLoginHref(lastRole.role, lastRole.email);
  return devLoginHref("admin", DEV_EMAIL_FOR_ROLE.admin);
}

function primaryCtaAriaLabel(authStub: boolean, lastRole: LastRoleRecord | null): string {
  if (!authStub) return "Sign in";
  if (lastRole) return `Enter application as ${lastRole.name} (${ROLE_LABEL[lastRole.role]})`;
  return "Enter application as admin";
}

export function PrimaryCta({ authStub, lastRole, ssoHref }: PrimaryCtaProps): JSX.Element {
  return (
    <a
      href={primaryCtaHref(authStub, lastRole, ssoHref)}
      className="flex w-full items-center justify-center gap-2.5 rounded-[var(--radius-pill)] bg-[var(--color-brand-accent)] px-6 py-4 font-[family-name:var(--font-sans)] text-base font-semibold tracking-[-0.01em] text-[var(--color-primary-foreground)] transition-[background-color,opacity,transform] hover:bg-[var(--color-primary)] hover:-translate-y-px active:translate-y-0 active:opacity-90"
      style={{
        minHeight: PRIMARY_CTA_MIN_HEIGHT,
        boxShadow: "var(--shadow-primary-cta)",
      }}
      aria-label={primaryCtaAriaLabel(authStub, lastRole)}
      data-testid="primary-cta"
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
        <polyline points="10 17 15 12 10 7" />
        <line x1="15" y1="12" x2="3" y2="12" />
      </svg>
      {authStub ? "Enter Application" : "Sign in"}
    </a>
  );
}

interface LastRoleCardProps {
  readonly lastRoleLoaded: boolean;
  readonly lastRole: LastRoleRecord | null;
}

// The shared minimum height keeps each AUTH_STUB state visually stable.
export function LastRoleCard({ lastRoleLoaded, lastRole }: LastRoleCardProps): JSX.Element {
  if (!lastRoleLoaded) {
    return (
      <div className={STUB_CARD_CLASSNAME} data-testid="last-role-hint-skeleton" aria-hidden="true">
        <Skeleton className="h-3.5 w-40" />
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          {sessionRoleSchema.options.map((role) => (
            <Skeleton key={role} className="h-11 rounded" />
          ))}
        </div>
      </div>
    );
  }
  if (lastRole) {
    return (
      <div className={STUB_CARD_CLASSNAME} data-testid="last-role-hint">
        <p className="text-xs leading-snug text-[var(--color-muted-foreground)]">
          Last session:{" "}
          <span className="font-semibold text-[var(--color-foreground)]">{lastRole.name}</span>{" "}
          <span className="whitespace-nowrap">· {ROLE_LABEL[lastRole.role]}</span>
        </p>
        <RoleOptionsList />
      </div>
    );
  }
  return (
    <div className={STUB_CARD_CLASSNAME} data-testid="role-picker">
      <p className="text-xs leading-snug text-[var(--color-muted-foreground)]">Sign in as:</p>
      <RoleOptionsList />
    </div>
  );
}
