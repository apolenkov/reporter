"use client";

import { useQuery } from "@tanstack/react-query";
import type { OrganizationPublic } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { useSearchParams } from "next/navigation";
import { type JSX, type ReactNode, Suspense, useEffect, useReducer } from "react";

import { PulseBackground, PulseMark, Tagline } from "../../features/landing";
import { useTranslations } from "../../i18n/provider";
import { type LastRoleRecord, readLastRole } from "../../shared/lib/auth/last-role";
import {
  rememberReturnTo,
  takeReturnTo,
  useForgetSignedIn,
} from "../../shared/lib/navigation/return-to";
import { sanitizeNext } from "../../shared/lib/navigation/safe-next";
import { getScalarSearchParam } from "../../shared/lib/navigation/scalar-search-param";
import { shortRevision } from "../../shared/lib/runtime/short-revision";
import { webEnv } from "../../shared/lib/runtime/web-env";
import { useTRPC } from "../../shared/lib/trpc/trpc-context";
import { WholeWords } from "../../shared/ui/layout/whole-words";
import { LastRoleCard, PrimaryCta, ReturnNotice } from "../login-page-controls";
import { defaultRedirectFor, getSessionRole } from "./login-page-roles";

const AUTH_STUB = webEnv.authStub();
const APP_VERSION = shortRevision(webEnv.appVersion());

interface LoginPageClientProps {
  readonly initialOrg: OrganizationPublic;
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
      // useReducer reducer: React passes the current state first; the action value wins.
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
      <div className="relative z-10 max-w-120">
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

function SignInHeading() {
  const t = useTranslations("site");
  return (
    <>
      <h1 className="font-display text-2xl font-semibold leading-tight tracking-[-0.02em] lg:sr-only">
        <WholeWords text={t("brand.name")} />
      </h1>
      <p className="mb-8 mt-2 text-base lg:hidden text-[var(--color-muted-foreground)]">
        {t("login.subtitle")}
      </p>

      <h2 className="mb-5 font-display text-xl font-semibold tracking-[-0.01em] text-[var(--color-foreground)]">
        {t("login.heading")}
      </h2>
    </>
  );
}

function LastRoleSection({
  lastRole,
  lastRoleLoaded,
}: {
  readonly lastRole: LastRoleRecord | null;
  readonly lastRoleLoaded: boolean;
}) {
  return (
    <>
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
    </>
  );
}

// The hero already names the organization from lg up, so the footer keeps
// only the build version there.
function SignInFooter({ orgFullName }: { readonly orgFullName: string }) {
  const t = useTranslations("site");
  return (
    <div className={APP_VERSION ? undefined : "lg:hidden"}>
      <div className="mx-auto my-10 h-px w-full max-w-80 bg-[var(--color-border-subtle)]" />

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
  );
}

interface SignInPanelProps {
  readonly orgFullName: string;
  readonly lastRole: LastRoleRecord | null;
  readonly lastRoleLoaded: boolean;
  readonly ssoHref: string;
  readonly returnPath: string | null;
  readonly notice: ReactNode;
  readonly sessionProblem: ReactNode;
  readonly onSignIn: () => void;
}

function SignInPanel(props: SignInPanelProps) {
  return (
    <div className="relative flex w-full flex-col items-center justify-center bg-[var(--color-card)] px-6 sm:px-10 lg:w-120 lg:flex-none">
      <div className="w-full max-w-80 text-center wrap-anywhere">
        <SignInHeading />
        {props.notice}
        <PrimaryCta
          authStub={AUTH_STUB}
          lastRole={props.lastRole}
          ssoHref={props.ssoHref}
          returnPath={props.returnPath}
          onSignIn={props.onSignIn}
        />
        {props.sessionProblem}
        <LastRoleSection lastRole={props.lastRole} lastRoleLoaded={props.lastRoleLoaded} />
        <SignInFooter orgFullName={props.orgFullName} />
      </div>
    </div>
  );
}

// What the address of the sign-in page asks for.
function useLandingAddress() {
  const searchParams = useSearchParams();
  return {
    stayOnLanding: getScalarSearchParam(searchParams, "stay") === "1",
    requestedPath: sanitizeNext(getScalarSearchParam(searchParams, "next"), "") || null,
    reason: getScalarSearchParam(searchParams, "reason"),
  };
}

// initialOrg from RSC keeps SSR and first paint aligned, and makes the
// query data non-nullable: the server helper already resolved an identity.
function useOrganization(initialOrg: OrganizationPublic) {
  const trpc = useTRPC();
  return useQuery({
    ...trpc.org.getPublic.queryOptions(),
    initialData: initialOrg,
  }).data;
}

function sessionProblemNotice(sessionQ: {
  readonly isError: boolean;
  readonly isFetching: boolean;
  readonly refetch: () => Promise<unknown>;
}): ReactNode {
  if (!sessionQ.isError) return null;
  return (
    <SessionCheckError
      checking={sessionQ.isFetching}
      onCheckAgain={() => void sessionQ.refetch()}
    />
  );
}

// The session check, the stored role and what follows from their answers.
function useLandingSession({
  requestedPath,
  stayOnLanding,
}: Pick<ReturnType<typeof useLandingAddress>, "requestedPath" | "stayOnLanding">) {
  const trpc = useTRPC();
  // The public session query distinguishes a signed-out response from a
  // transport failure, which the panel reports separately.
  const sessionQ = useQuery(trpc.auth.me.queryOptions());
  const sessionRole = getSessionRole(sessionQ.data);
  // The developer sign-in answers with a session also without a cookie, so any answer counts there.
  const signedOut = sessionQ.isSuccess && (AUTH_STUB || sessionRole === undefined);

  const hint = useLastRoleHint();
  useSessionRedirect({
    hasSession: sessionRole !== undefined,
    sessionLoading: sessionQ.isLoading,
    requestedPath,
    homePath: defaultRedirectFor(sessionRole),
    stayOnLanding,
  });
  useForgetSignedIn(signedOut && requestedPath === null);

  return {
    ...hint,
    signedOut,
    sessionProblem: sessionProblemNotice(sessionQ),
  };
}

function ssoHrefFor(requestedPath: string | null): string {
  return requestedPath === null
    ? "/auth/saml/login"
    : `/auth/saml/login?next=${encodeURIComponent(requestedPath)}`;
}

function LoginPageBody({ initialOrg }: LoginPageClientProps) {
  const { requestedPath, stayOnLanding, reason } = useLandingAddress();
  const org = useOrganization(initialOrg);
  const session = useLandingSession({ requestedPath, stayOnLanding });

  return (
    <main id="main-content" tabIndex={-1} className="flex min-h-svh">
      <HeroPanel orgShortName={org.shortName} orgFullName={org.fullName} />
      <SignInPanel
        orgFullName={org.fullName}
        lastRole={session.lastRole}
        lastRoleLoaded={session.lastRoleLoaded}
        ssoHref={ssoHrefFor(requestedPath)}
        returnPath={requestedPath}
        notice={
          requestedPath === null ? null : (
            <ReturnNotice reason={reason} signedOut={session.signedOut} />
          )
        }
        sessionProblem={session.sessionProblem}
        onSignIn={() => {
          rememberReturnTo(requestedPath);
        }}
      />
    </main>
  );
}
