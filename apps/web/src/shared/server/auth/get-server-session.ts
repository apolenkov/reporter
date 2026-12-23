import "server-only";

import { AUTH_COOKIE_NAME, type UserSession } from "@weeklyreport/shared";
import { cookies } from "next/headers";

import { prefetchAuthMe } from "../query/screen-prefetch";
import { getServerQueryContext } from "../query/server-query-context";
import {
  requireApiUrl,
  SERVER_FETCH_TIMEOUT_MS,
  shouldUseDevAuthFallback,
  TRPC_BATCH_EMPTY_INPUT,
} from "../transport/api-url";
import { forwardedForHeader } from "../transport/forwarded-for";
import { decodeAuthMeResult, type ServerSessionResult } from "./decode-auth-me";

export type { ServerSessionResult };

const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;

async function resolveFromPrefetchedContext(): Promise<ServerSessionResult | null> {
  const context = await getServerQueryContext();
  if (!context) return null;
  const options = context.trpc.auth.me.queryOptions();
  const existing = context.queryClient.getQueryState(options.queryKey);
  if (existing?.status === "error") return { status: "unavailable" };
  if (existing?.status !== "success") await prefetchAuthMe(context);
  const state = context.queryClient.getQueryState(options.queryKey);
  if (state?.status !== "success") return { status: "unavailable" };
  const session = context.queryClient.getQueryData<UserSession | null>(options.queryKey);
  return session ? { status: "authenticated", session } : { status: "anonymous" };
}

function authMeHeaders(
  token: string | undefined,
  forwardedFor: string | undefined,
): Record<string, string> {
  return {
    ...(token ? { cookie: `${AUTH_COOKIE_NAME}=${token}` } : {}),
    ...(forwardedFor === undefined ? {} : { "X-Forwarded-For": forwardedFor }),
  };
}

async function readAuthMeResponse(response: Response): Promise<ServerSessionResult> {
  if (response.status === HTTP_UNAUTHORIZED || response.status === HTTP_FORBIDDEN) {
    return { status: "anonymous" };
  }
  if (!response.ok) return { status: "unavailable" };
  return decodeAuthMeResult((await response.json()) as unknown);
}

async function resolveUnprefetchedSession(): Promise<ServerSessionResult> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(AUTH_COOKIE_NAME)?.value;
    if (!token && !shouldUseDevAuthFallback()) return { status: "anonymous" };

    const forwardedFor = await forwardedForHeader();
    const apiUrl = requireApiUrl();
    const url = `${apiUrl}/trpc/auth.me?batch=1&input=${TRPC_BATCH_EMPTY_INPUT}`;
    const requestHeaders = authMeHeaders(token, forwardedFor);
    const response = await fetch(url, {
      method: "GET",
      ...(Object.keys(requestHeaders).length > 0 ? { headers: requestHeaders } : {}),
      cache: "no-store",
      signal: AbortSignal.timeout(SERVER_FETCH_TIMEOUT_MS),
    });
    return await readAuthMeResponse(response);
  } catch {
    return { status: "unavailable" };
  }
}

/**
 * Reads auth.me for server-side gates. On a document request it shares the
 * request's prefetched query client so layout, gate and screen use one answer.
 * A 429, transport failure or malformed answer is "unavailable" rather than
 * "anonymous", so a gate only denies on a reliable answer about the person
 * and role.
 */
export async function resolveServerSession(): Promise<ServerSessionResult> {
  const prefetched = await resolveFromPrefetchedContext();
  return prefetched ?? resolveUnprefetchedSession();
}

export async function getServerSession(): Promise<UserSession | null> {
  const result = await resolveServerSession();
  return result.status === "authenticated" ? result.session : null;
}
