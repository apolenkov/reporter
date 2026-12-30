"use client";

import { sessionRoleSchema } from "@weeklyreport/shared";
import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import type { JSX } from "react";

import { useTranslations } from "../i18n/provider";
import { type LastRoleRecord } from "../shared/lib/auth/last-role";
import { useWasSignedIn } from "../shared/lib/navigation/return-to";
import { SESSION_ENDED_REASON } from "../shared/lib/trpc/trpc";
import { DEV_EMAIL_FOR_ROLE, devLoginHref } from "./login-page-roles/login-page-roles";

const LOGIN_HAIRLINE_CLASSNAME = "border-[var(--color-border-warm)]";

// Reserve room for the last-session state while AUTH_STUB resolves it.
const STUB_CARD_CLASSNAME = `min-h-40 rounded-md border ${LOGIN_HAIRLINE_CLASSNAME} bg-[var(--color-surface-empty)] px-3 py-2.5 text-left`;

// A full name and role can wrap to two lines before the role buttons.
const ROLE_HEADING_CLASSNAME =
  "min-h-[2lh] text-compact leading-snug text-[var(--color-muted-foreground)]";

const PRIMARY_CTA_MIN_HEIGHT = "3.25rem";

function RoleOptionsList() {
  const t = useTranslations("site");
  const tCommon = useTranslations("common");
  return (
    <ul
      className="mt-2 grid gap-2 sm:grid-cols-2"
      aria-label={t("login.signInAs")}
      data-testid="last-role-switcher"
    >
      {sessionRoleSchema.options.map((role) => (
        <li key={role}>
          <a
            href={devLoginHref(role, DEV_EMAIL_FOR_ROLE[role])}
            className={`flex min-h-11 items-center justify-center rounded border ${LOGIN_HAIRLINE_CLASSNAME} bg-[var(--color-card)] px-2 py-1.5 text-center text-sm font-semibold text-[var(--color-foreground)] transition-colors hover:border-[var(--color-brand-accent)] hover:text-[var(--color-brand-accent)]`}
            data-testid={`last-role-option-${role}`}
          >
            {tCommon(`roles.${role}`)}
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
  /** The page asked for before sign-in, already checked. */
  readonly returnPath: string | null;
  readonly onSignIn: () => void;
}

function primaryCtaHref({
  authStub,
  lastRole,
  ssoHref,
  returnPath,
}: Omit<PrimaryCtaProps, "onSignIn">): string {
  if (!authStub) return ssoHref;
  if (lastRole) return devLoginHref(lastRole.role, lastRole.email, returnPath);
  return devLoginHref("admin", DEV_EMAIL_FOR_ROLE.admin, returnPath);
}

function usePrimaryCtaAriaLabel(authStub: boolean, lastRole: LastRoleRecord | null): string {
  const t = useTranslations("site");
  const tCommon = useTranslations("common");
  if (!authStub) return t("login.signIn");
  if (lastRole) {
    return t("login.enterAsUser", {
      name: lastRole.name,
      role: tCommon(`roles.${lastRole.role}`),
    });
  }
  return t("login.enterAsAdmin");
}

function SignInIcon() {
  return (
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
  );
}

export function PrimaryCta({
  authStub,
  lastRole,
  ssoHref,
  returnPath,
  onSignIn,
}: PrimaryCtaProps): JSX.Element {
  const t = useTranslations("site");
  const ariaLabel = usePrimaryCtaAriaLabel(authStub, lastRole);
  return (
    <a
      href={primaryCtaHref({ authStub, lastRole, ssoHref, returnPath })}
      onClick={onSignIn}
      className="flex w-full items-center justify-center gap-2.5 rounded-[var(--radius-pill)] bg-[var(--color-brand-accent)] px-6 py-4 text-base font-semibold tracking-[-0.01em] text-[var(--color-primary-foreground)] transition-[background-color,opacity,transform] hover:bg-[var(--color-primary)] hover:-translate-y-px active:translate-y-0 active:opacity-90"
      style={{
        minHeight: PRIMARY_CTA_MIN_HEIGHT,
        boxShadow: "var(--shadow-primary-cta)",
      }}
      aria-label={ariaLabel}
      data-testid="primary-cta"
    >
      <SignInIcon />
      {authStub ? t("login.enterApplication") : t("login.signIn")}
    </a>
  );
}

interface ReturnNoticeProps {
  readonly reason: string | null;
  /** The session check has answered that nobody is signed in. */
  readonly signedOut: boolean;
}

// Says why the reader is here instead of the page they asked for.
export function ReturnNotice({ reason, signedOut }: ReturnNoticeProps): JSX.Element {
  const t = useTranslations("site");
  const signedInBefore = useWasSignedIn();
  const sessionEnded = reason === SESSION_ENDED_REASON || (signedInBefore && signedOut);
  return (
    <p role="status" className="mb-5 text-sm text-foreground">
      {sessionEnded ? t("login.sessionEnded") : t("login.returnAfterSignIn")}
    </p>
  );
}

interface LastRoleCardProps {
  readonly lastRoleLoaded: boolean;
  readonly lastRole: LastRoleRecord | null;
}

function LastRoleSkeleton() {
  return (
    <div className={STUB_CARD_CLASSNAME} data-testid="last-role-hint-skeleton" aria-hidden="true">
      <div className={ROLE_HEADING_CLASSNAME}>
        <Skeleton className="h-3.5 w-40" />
        <Skeleton className="mt-1 h-3.5 w-24" />
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {sessionRoleSchema.options.map((role) => (
          <Skeleton key={role} className="h-11 rounded" />
        ))}
      </div>
    </div>
  );
}

function LastSessionHint({ lastRole }: { readonly lastRole: LastRoleRecord }) {
  const t = useTranslations("site");
  const tCommon = useTranslations("common");
  return (
    <div className={STUB_CARD_CLASSNAME} data-testid="last-role-hint">
      <p className={ROLE_HEADING_CLASSNAME}>
        {t.rich("login.lastSession", {
          name: lastRole.name,
          role: tCommon(`roles.${lastRole.role}`),
          strong: (chunks) => (
            <span className="font-semibold text-[var(--color-foreground)]">{chunks}</span>
          ),
        })}
      </p>
      <RoleOptionsList />
    </div>
  );
}

function RolePicker() {
  const t = useTranslations("site");
  return (
    <div className={STUB_CARD_CLASSNAME} data-testid="role-picker">
      <p className={ROLE_HEADING_CLASSNAME}>{t("login.signInAsHeading")}</p>
      <RoleOptionsList />
    </div>
  );
}

// The shared minimum height keeps each AUTH_STUB state visually stable.
export function LastRoleCard({ lastRoleLoaded, lastRole }: LastRoleCardProps): JSX.Element {
  if (!lastRoleLoaded) return <LastRoleSkeleton />;
  if (lastRole) return <LastSessionHint lastRole={lastRole} />;
  return <RolePicker />;
}
