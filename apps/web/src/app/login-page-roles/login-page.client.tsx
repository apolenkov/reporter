"use client";

import { useQuery } from "@tanstack/react-query";
import type { OrganizationPublic } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { useSearchParams } from "next/navigation";
import { type JSX, type ReactNode, Suspense, useEffect, useReducer } from "react";

import { PulseBackground, PulseMark, Tagline } from "../../features/landing";
import { useTranslations } from "../../i18n/provider";
import { type LastRoleRecord, readLastRole } from "../../shared/lib/auth/last-role";
import { rememberReturnTo, takeReturnTo } from "../../shared/lib/navigation/return-to";
import { sanitizeNext } from "../../shared/lib/navigation/safe-next";
import { getScalarSearchParam } from "../../shared/lib/navigation/scalar-search-param";
import { webEnv } from "../../shared/lib/runtime/web-env";
import { SESSION_ENDED_REASON } from "../../shared/lib/trpc/trpc";
import { useTRPC } from "../../shared/lib/trpc/trpc-context";
import { LastRoleCard, PrimaryCta } from "../login-page-controls";
import { defaultRedirectFor, getSessionRole } from "./login-page-roles";

const AUTH_STUB = webEnv.authStub();
const APP_VERSION = webEnv.appVersion();

interface LoginPageClientProps {
  initialOrg: OrganizationPublic;
}

export function LoginPageClient({ initialOrg }: LoginPageClientProps): JSX.Element {
  // Next 16 strict prerender: useSearchParams must run inside a Suspense
  // boundary or the / page bails out of static export. Wrap the body so
  // the client-only param read is suspended during prerender.
  return (
    <Suspense fallback={null}>
      <LoginPageBody initialOrg={initialOrg} />
    </Suspense>
  );
}

// Last-role hint: client-only localStorage read so SSR/first paint match.
function useLastRoleHint() {
  const [state, load] = useReducer(
    (
      _state: {
        readonly lastRole: LastRoleRecord | null;
        readonly loaded: boolean;
      },
      lastRole: LastRoleRecord | null,
    ) => ({ lastRole, loaded: true }),
    { lastRole: null, loaded: !AUTH_STUB },
  );
  useEffect(() => {
    if (!AUTH_STUB) return;
    load(readLastRole());
  }, []);
  return { lastRole: state.lastRole, lastRoleLoaded: state.loaded };
}

// AUTH_STUB: no auto-redirect (DEV_SESSION without cookie loops with proxy).
// The address names the page to open, or the tab remembers it from before the
// identity provider; otherwise the role's home page opens.
function useSessionRedirect({
  hasSession,
  sessionLoading,
  requestedPath,
  homePath,
  stayOnLanding,
}: {
  readonly hasSession: boolean;
  readonly sessionLoading: boolean;
  readonly requestedPath: string | null;
  readonly homePath: string;
  readonly stayOnLanding: boolean;
}) {
  useEffect(() => {
    if (AUTH_STUB) return;
    if (sessionLoading || stayOnLanding) return;
    if (!hasSession) return;
    // Taken even when the address wins, so a later visit does not open an old page.
    const remembered = takeReturnTo();
    window.location.replace(requestedPath ?? sanitizeNext(remembered, homePath));
  }, [hasSession, sessionLoading, requestedPath, homePath, stayOnLanding]);
}

function HeroPanel({
  orgShortName,
  orgFullName,
}: {
  readonly orgShortName: string;
  readonly orgFullName: string;
}) {
  return (
    <div className="relative hidden flex-1 flex-col items-start justify-center overflow-hidden p-16 text-[var(--color-on-dark)] lg:flex">
      <PulseBackground />
      <div className="relative z-10 max-w-[480px]">
        <PulseMark />
        <Tagline />
        <p className="mt-10 text-xs uppercase tracking-[0.22em] text-[var(--color-on-dark)]">
          {orgShortName} · {orgFullName}
        </p>
      </div>
    </div>
  );
}

// Stays empty until the stored role is read so the centered line is written
// once instead of being replaced (and shifted) by the resume text.
function LastRoleStatus({
  lastRole,
  lastRoleLoaded,
}: {
  readonly lastRole: LastRoleRecord | null;
  readonly lastRoleLoaded: boolean;
}) {
  const t = useTranslations("site");
  const tCommon = useTranslations("common");
  if (!AUTH_STUB) return <p>{t("login.secureSignIn")}</p>;
  if (!lastRoleLoaded) return null;
  return (
    <p>
      {lastRole
        ? t("login.resumingAs", { role: tCommon(`roles.${lastRole.role}`) })
        : t("login.devModeDefault")}
    </p>
  );
}

// Says why the reader is here instead of the page they asked for.
function ReturnNotice({ sessionEnded }: { readonly sessionEnded: boolean }) {
  const t = useTranslations("site");
  return (
    <p role="status" className="mb-5 text-sm text-foreground">
      {sessionEnded ? t("login.sessionEnded") : t("login.returnAfterSignIn")}
    </p>
  );
}

function SessionCheckError({
  checking,
  onCheckAgain,
}: {
  readonly checking: boolean;
  readonly onCheckAgain: () => void;
}) {
  const t = useTranslations("site");
  return (
    <div
      className="mt-5 space-y-3 text-sm text-foreground"
      role="alert"
      data-testid="landing-session-error"
    >
      <p>{t("login.sessionError")}</p>
      <Button type="button" variant="outline" size="touch" busy={checking} onClick={onCheckAgain}>
        {t("login.checkAgain")}
      </Button>
    </div>
  );
}

function SignInPanel({
  orgFullName,
  lastRole,
  lastRoleLoaded,
  ssoHref,
  notice,
  sessionProblem,
  onSignIn,
}: {
  readonly orgFullName: string;
  readonly lastRole: LastRoleRecord | null;
  readonly lastRoleLoaded: boolean;
  readonly ssoHref: string;
  readonly notice: ReactNode;
  readonly sessionProblem: ReactNode;
  readonly onSignIn: () => void;
}) {
  const t = useTranslations("site");
  return (
    <div className="relative flex w-full flex-col items-center justify-center bg-[var(--color-card)] px-6 sm:px-10 lg:w-[480px] lg:flex-none">
      <div className="w-full max-w-[320px] text-center">
        <h1 className="font-display text-2xl font-semibold leading-tight tracking-[-0.02em] lg:sr-only">
          {t("brand.name")}
        </h1>
        <p className="mb-8 mt-2 text-base lg:hidden text-[var(--color-muted-foreground)]">
          {t("login.subtitle")}
        </p>

        <h2 className="mb-5 font-display text-xl font-semibold tracking-[-0.01em] text-[var(--color-foreground)]">
          {t("login.heading")}
        </h2>

        {notice}
        <PrimaryCta
          authStub={AUTH_STUB}
          lastRole={lastRole}
          ssoHref={ssoHref}
          onSignIn={onSignIn}
        />
        {sessionProblem}

        <div
          className="mt-6 flex min-h-8 items-start justify-center text-compact leading-4 tracking-[0.02em] text-[var(--color-muted-foreground)]"
          data-testid="last-role-status"
        >
          <LastRoleStatus lastRole={lastRole} lastRoleLoaded={lastRoleLoaded} />
        </div>

        {AUTH_STUB && (
          <div className="mt-4">
            <LastRoleCard lastRoleLoaded={lastRoleLoaded} lastRole={lastRole} />
          </div>
        )}

        {/* The hero already names the organization from lg up, so the footer
            keeps only the build version there. */}
        <div className={APP_VERSION ? undefined : "lg:hidden"}>
          <div className="mx-auto my-10 h-px w-full max-w-[320px] bg-[var(--color-border-subtle)]" />

          <p className="text-xs tracking-[0.02em] text-[var(--color-muted-foreground)]">
            <span className="lg:hidden">{orgFullName}</span>
            {APP_VERSION && (
              <>
                <span className="lg:hidden"> · </span>
                {t("login.version", { version: APP_VERSION })}
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}

function LoginPageBody({ initialOrg }: LoginPageClientProps) {
  const searchParams = useSearchParams();
  const trpc = useTRPC();

  // The public session query distinguishes a signed-out response from a
  // transport failure, which the panel reports separately below.
  const sessionQ = useQuery(trpc.auth.me.queryOptions());
  const sessionRole = getSessionRole(sessionQ.data);

  // initialOrg from RSC keeps SSR and first paint aligned, and makes the
  // query data non-nullable: the server helper already resolved an identity.
  const orgQ = useQuery({
    ...trpc.org.getPublic.queryOptions(),
    initialData: initialOrg,
  });
  const org = orgQ.data;

  const stayOnLanding = getScalarSearchParam(searchParams, "stay") === "1";
  const requestedPath = sanitizeNext(getScalarSearchParam(searchParams, "next"), "") || null;
  const sessionEnded = getScalarSearchParam(searchParams, "reason") === SESSION_ENDED_REASON;

  const { lastRole, lastRoleLoaded } = useLastRoleHint();
  useSessionRedirect({
    hasSession: sessionRole !== undefined,
    sessionLoading: sessionQ.isLoading,
    requestedPath,
    homePath: defaultRedirectFor(sessionRole),
    stayOnLanding,
  });

  const ssoHref =
    requestedPath === null
      ? "/auth/saml/login"
      : `/auth/saml/login?next=${encodeURIComponent(requestedPath)}`;

  return (
    <main id="main-content" tabIndex={-1} className="flex min-h-svh">
      <HeroPanel orgShortName={org.shortName} orgFullName={org.fullName} />
      <SignInPanel
        orgFullName={org.fullName}
        lastRole={lastRole}
        lastRoleLoaded={lastRoleLoaded}
        ssoHref={ssoHref}
        notice={requestedPath === null ? null : <ReturnNotice sessionEnded={sessionEnded} />}
        sessionProblem={
          sessionQ.isError ? (
            <SessionCheckError
              checking={sessionQ.isFetching}
              onCheckAgain={() => void sessionQ.refetch()}
            />
          ) : null
        }
        onSignIn={() => rememberReturnTo(requestedPath)}
      />
    </main>
  );
}
