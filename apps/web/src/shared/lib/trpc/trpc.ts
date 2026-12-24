import type { QueryClient, UseMutationResult, UseQueryResult } from "@tanstack/react-query";
import {
  createTRPCClient as createTRPCClientCore,
  httpBatchLink,
  routerType,
  splitLink,
  type TRPCClient,
  TRPCClientError,
  type TRPCClientErrorLike,
  type TRPCLink,
} from "@trpc/client";
import {
  type Observable,
  observable,
  type Observer,
  type Unsubscribable,
} from "@trpc/server/observable";
import { createTRPCOptionsProxy, type TRPCOptionsProxy } from "@trpc/tanstack-react-query";
import type { AppRouter } from "@weeklyreport/api/infrastructure/trpc/trpc/trpc.router";
import { ADMIN_RECORD_CHANGED_MESSAGE } from "@weeklyreport/shared";
import superjson from "superjson";

import { isSessionTransitionActive, runAfterSessionTransition } from "../auth/session-transition";
import { createTraceparent } from "../telemetry/trace-context";

// Pages where a 401 must not redirect (would loop): login and /auth/* callbacks.
const AUTH_REDIRECT_EXEMPT = /^\/(?:$|auth(?:\/|$))/;

/** Tells the sign-in page why the reader is there. */
export const SESSION_ENDED_REASON = "session-ended";

const HTTP_UNAUTHORIZED = 401;
const HTTP_CONFLICT = 409;

// Each goes in a request of its own: the menu must not wait for a heavy table, nor one panel for another.
const SEPARATE_PROCEDURES = [
  "activity.live",
  "admin.listReopenRequests",
  "admin.snapshot",
  "ai.availability",
  "analytics.leadVelocity",
  "analytics.trafficLightHistory",
  "auth.me",
  "review.dashboard",
  "weeklyReport.get",
] as const;

export function needsOwnRequest(path: string): boolean {
  return (SEPARATE_PROCEDURES as readonly string[]).includes(path);
}

// Redirect target is '/' (no /login route); original path is ?next=, the cause is ?reason=.
export function createAuthRedirectHandler(): (err: unknown) => boolean {
  return (err: unknown): boolean => {
    if (typeof window === "undefined") return false;
    if (!(err instanceof TRPCClientError)) return false;

    const data = err.data as { httpStatus?: number; code?: string } | undefined;
    const httpStatus = data?.httpStatus;
    const code = data?.code;
    const isUnauthorized = httpStatus === HTTP_UNAUTHORIZED || code === "UNAUTHORIZED";
    if (!isUnauthorized) return false;
    // An explicit logout/role switch owns navigation. Swallow a late 401 from
    // old-session work so it cannot replace the intended destination.
    if (isSessionTransitionActive()) return true;

    const { pathname, search } = window.location;
    if (AUTH_REDIRECT_EXEMPT.test(pathname)) return false;

    // Use just pathname+search for assign — keeps the host and scheme
    // implicit (some tests stub window.location and don't include origin).
    window.location.assign(
      `/?next=${encodeURIComponent(pathname + search)}&reason=${SESSION_ENDED_REASON}`,
    );
    return true;
  };
}

function subscribeAfterSessionTransition<TValue, TError>(
  source: Observable<TValue, TError>,
  observer: Observer<TValue, TError>,
  signal: AbortSignal | null | undefined,
): () => void {
  const state: { subscription?: Unsubscribable } = {};
  const stopWaiting = runAfterSessionTransition(() => {
    if (signal?.aborted) {
      observer.complete();
      return;
    }
    state.subscription = source.subscribe(observer);
  });

  return () => {
    stopWaiting();
    state.subscription?.unsubscribe();
  };
}

export function createSessionTransitionLink(): TRPCLink<AppRouter> {
  return () =>
    ({ next, op }) => {
      const source = next(op);
      return observable((observer) => subscribeAfterSessionTransition(source, observer, op.signal));
    };
}

function forwardUnlessRedirecting<TValue, TError>(
  source: Observable<TValue, TError>,
  observer: Observer<TValue, TError>,
  handle: (err: unknown) => boolean,
): () => void {
  const subscription = source.subscribe({
    next: (value) => {
      observer.next(value);
    },
    error: (err) => {
      // Redirect is in flight — do not propagate the error.
      if (handle(err)) return;
      observer.error(err);
    },
    complete: () => {
      observer.complete();
    },
  });
  return () => {
    subscription.unsubscribe();
  };
}

// Runs before httpBatchLink; swallows the error once redirect is in flight
// so callers do not also toast/throw during navigation.
export function createAuthRedirectLink(): TRPCLink<AppRouter> {
  const handle = createAuthRedirectHandler();
  return () =>
    ({ next, op }) =>
      observable((observer) => forwardUnlessRedirecting(next(op), observer, handle));
}

// Optimistic-lock rejection on a stale section write — callers refetch rather than generic-error.
export function isConflictError(err: unknown): boolean {
  if (!(err instanceof TRPCClientError)) return false;
  const data = err.data as { httpStatus?: number; code?: string } | undefined;
  return data?.code === "CONFLICT" || data?.httpStatus === HTTP_CONFLICT;
}

// Admin record version mismatch — the server sends one stable message so the
// edit window can offer loading fresh data instead of a generic error.
export function isRecordChangedError(err: unknown): boolean {
  return err instanceof Error && err.message === ADMIN_RECORD_CHANGED_MESSAGE;
}

export function makeTRPCClient(): TRPCClient<AppRouter> {
  const transportOptions = {
    transformer: superjson,
    url: "/trpc",
    headers: () => ({ traceparent: createTraceparent() }),
  } as const;

  return createTRPCClientCore({
    router: routerType<AppRouter>(),
    links: [
      createSessionTransitionLink(),
      // Auth redirect MUST come before the transport so it can observe the
      // network error stream and short-circuit before the caller sees it.
      createAuthRedirectLink(),
      splitLink({
        condition: ({ path }) => needsOwnRequest(path),
        // Same batch wire format, one procedure per request.
        true: httpBatchLink({ ...transportOptions, maxItems: 1 }),
        false: httpBatchLink(transportOptions),
      }),
    ],
  });
}

export function makeTRPCProxy(queryClient: QueryClient): TRPCOptionsProxy<AppRouter> {
  return createTRPCOptionsProxy<AppRouter>({
    client: makeTRPCClient(),
    queryClient,
  });
}

export type TRPCProxy = TRPCOptionsProxy<AppRouter>;

interface TRPCProcedureTypeHelper {
  readonly "~types": {
    readonly input: unknown;
    readonly output: unknown;
    readonly errorShape: unknown;
  };
}

export type TRPCMutationResult<TProcedure extends TRPCProcedureTypeHelper> = UseMutationResult<
  TProcedure["~types"]["output"],
  TRPCClientErrorLike<{
    transformer: true;
    errorShape: TProcedure["~types"]["errorShape"];
  }>,
  TProcedure["~types"]["input"]
>;

export type TRPCProcedureOutput<
  TProcedure extends {
    readonly "~types": { readonly output: unknown };
  },
> = TProcedure["~types"]["output"];

export type TRPCQueryResult<TProcedure extends TRPCProcedureTypeHelper> = UseQueryResult<
  TProcedure["~types"]["output"],
  TRPCClientErrorLike<{
    transformer: true;
    errorShape: TProcedure["~types"]["errorShape"];
  }>
>;
