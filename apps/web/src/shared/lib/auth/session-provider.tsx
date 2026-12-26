"use client";

import { useQuery } from "@tanstack/react-query";
import type { Role, UserSession } from "@weeklyreport/shared";
import { createContext, type JSX, type ReactNode, useContext, useEffect, useMemo } from "react";

import { useTranslations } from "../../../i18n/provider";
import { useQueryErrorHandler } from "../../hooks/query/use-query-error-handler";
import { PageState } from "../../ui/feedback/page-state/page-state";
import { rememberSignedIn } from "../navigation/return-to";
import { webEnv } from "../runtime/web-env";
import { useTRPC } from "../trpc/trpc-context";
import { writeLastRole } from "./last-role";
import { usePrivateDraftCacheBoundary } from "./use-private-draft-cache-boundary";

// auth.me is publicProcedure so a null session does not trip the 401 redirect;
// the loading boundary stays on this provider rather than on routing.

// sessionRoleSchema includes 'admin' for SAML claim mapping; adminProcedure and
// headProcedure resolve to the same authorization.
export interface SessionUser {
  id: string;
  name: string;
  // Structured full-name fields from auth.me; optional for SAML stubs / PDF-export sessions.
  lastName?: string | undefined;
  firstName?: string | undefined;
  middleName?: string | null | undefined;
  email: string;
  role: Role;
  reportingGroupName?: string | undefined;
}

// Hydrated on auth.me for the nav brand and the organization clock; anonymous
// pages use org.getPublic instead.
interface SessionOrganization {
  shortName: string;
  fullName: string;
  timeZone: string;
}

export interface SessionState {
  user: SessionUser | null;
  organization: SessionOrganization | null;
  isLoading: boolean;
  isAuthenticated: boolean;
}

// Exported so tests can opt in to graceful degradation without a provider.
// useSession() still throws when context is absent.
export const SessionContext = createContext<SessionState | null>(null);

function toSessionUser(data: UserSession): SessionUser {
  return {
    id: data.userId,
    name: data.name,
    lastName: data.lastName,
    firstName: data.firstName,
    middleName: data.middleName,
    email: data.email,
    role: data.role,
    reportingGroupName: data.reportingGroupName,
  };
}

// Organization is optional because older JWTs may not carry it.
function toSessionOrganization(
  organization: UserSession["organization"],
): SessionOrganization | null {
  if (!organization) return null;
  return {
    shortName: organization.shortName,
    fullName: organization.fullName,
    timeZone: organization.timeZone,
  };
}

function mapSessionState(data: UserSession | null | undefined): SessionState {
  if (!data) {
    // undefined means unresolved — including a pending query whose retry is
    // paused offline or in a background tab, where TanStack reports
    // isLoading false; null means resolved unauthenticated.
    return {
      user: null,
      organization: null,
      isLoading: data === undefined,
      isAuthenticated: false,
    };
  }
  return {
    user: toSessionUser(data),
    organization: toSessionOrganization(data.organization),
    isLoading: false,
    isAuthenticated: true,
  };
}

function SessionLoadError({
  isRetrying,
  onRetry,
}: {
  readonly isRetrying: boolean;
  readonly onRetry: () => void;
}) {
  const t = useTranslations("site");
  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="flex min-h-svh items-center justify-center p-6"
    >
      <PageState
        title={t("errors.sessionTitle")}
        description={t("errors.sessionDescription")}
        retry={{
          label: t("errors.tryAgain"),
          pendingLabel: t("errors.retrying"),
          retrying: isRetrying,
          onRetry,
        }}
      />
    </main>
  );
}

function AccessUpdateNotice() {
  const t = useTranslations("site");
  return (
    <main id="main-content" tabIndex={-1} className="p-6">
      <p role="status" className="text-sm">
        {t("errors.updatingAccess")}
      </p>
    </main>
  );
}

// What this browser keeps about a signed-in person.
function useRememberSession({ isAuthenticated, user }: SessionState): void {
  // Signed out keeps the mark: sign-out and the sign-in page remove it, not this provider.
  useEffect(() => {
    if (isAuthenticated) rememberSignedIn(true);
  }, [isAuthenticated]);

  // Client-only write so the landing page can offer a 1-click resume hint.
  useEffect(() => {
    if (!webEnv.authStub() || !isAuthenticated || !user) return;
    writeLastRole({
      role: user.role,
      email: user.email,
      name: user.name,
    });
  }, [isAuthenticated, user]);
}

const LOAD_FAILURE_REPORT = {
  component: "SessionProvider",
  event: "auth.session.load_failed",
  procedure: "auth.me",
};

export function SessionProvider({ children }: { readonly children: ReactNode }): JSX.Element {
  const trpc = useTRPC();
  const query = useQuery(trpc.auth.me.queryOptions());
  const { data } = query;
  const clearingPrivateDrafts = usePrivateDraftCacheBoundary(data);
  useQueryErrorHandler(query, LOAD_FAILURE_REPORT);

  const value = useMemo(() => mapSessionState(data), [data]);

  useRememberSession(value);

  // A failed background check keeps the page and its unsaved input: the server
  // still authorizes every request, and the next focus checks again.
  if (query.isError && data === undefined) {
    return (
      <SessionLoadError
        isRetrying={query.isFetching}
        onRetry={() => {
          void query.refetch().catch(() => undefined);
        }}
      />
    );
  }

  if (clearingPrivateDrafts) return <AccessUpdateNotice />;

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error("useSession must be used within <SessionProvider>");
  }
  return ctx;
}

/**
 * The one organization clock web screens format moments in. auth.me is
 * prefetched on the server, so the zone is normally there on the first render.
 * Until the session resolves, moments are shown on UTC and their zone label says
 * so; the browser's clock is never used, and a slow auth.me does not break a screen.
 */
export function useOrganizationTimeZone(): string {
  return useContext(SessionContext)?.organization?.timeZone ?? "UTC";
}
