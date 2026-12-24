const BYTES_PER_KIBIBYTE = 1024;
const MAX_BODY_KIBIBYTES = 1024;
const MILLISECONDS_PER_SECOND = 1000;
export const SENTRY_TUNNEL_MAX_BODY_BYTES = MAX_BODY_KIBIBYTES * BYTES_PER_KIBIBYTE;
export const SENTRY_TUNNEL_WINDOW_MS = 60_000;
export const SENTRY_TUNNEL_RETRY_AFTER_SECONDS = SENTRY_TUNNEL_WINDOW_MS / MILLISECONDS_PER_SECOND;
export const SENTRY_TUNNEL_MAX_REQUESTS_PER_WINDOW = 30;
export const SENTRY_TUNNEL_MAX_CLIENT_BUCKETS = 1024;
const MAX_CLIENT_KEY_LENGTH = 128;

import { webEnv } from "../../shared/lib/runtime/web-env";
import { createSentryTunnelQuota } from "./sentry-tunnel-quota";

const clientQuota = createSentryTunnelQuota({
  windowMs: SENTRY_TUNNEL_WINDOW_MS,
  maxRequests: SENTRY_TUNNEL_MAX_REQUESTS_PER_WINDOW,
  maxClients: SENTRY_TUNNEL_MAX_CLIENT_BUCKETS,
  maxKeyLength: MAX_CLIENT_KEY_LENGTH,
});

/**
 * Resolves the edge-provided client identity for the process-local quota.
 * Caddy overwrites X-Forwarded-For with the remote address at the edge.
 */
export function resolveSentryTunnelClientKey(req: Request): string {
  const realAddress = req.headers.get("x-real-ip")?.trim();
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  // A blank header counts as absent, so the next source is used.
  const address = [realAddress, forwarded].find((value) => value !== undefined && value !== "");
  return (address ?? "anonymous").slice(0, MAX_CLIENT_KEY_LENGTH);
}

/**
 * Applies a bounded, process-local admission quota to the browser telemetry
 * tunnel. Attempts that begin streaming count even when their body later
 * proves invalid; external edge-wide rate limiting remains a deployment concern.
 */
export function consumeSentryTunnelQuota(clientKey: string, now?: number): boolean {
  // The quota owner supplies the monotonic default; callers only inject a
  // clock in tests, always on the same monotonic scale.
  return clientQuota.consume(clientKey, now);
}

function configuredDsn(): string | undefined {
  const serverDsn = process.env.SENTRY_DSN?.trim();
  if (serverDsn) return serverDsn;

  return webEnv.sentryDsn();
}

function isUsableDsn(parsed: URL): boolean {
  return /^https?:$/.test(parsed.protocol) && parsed.username !== "";
}

function envelopeEndpoint(parsed: URL): URL | undefined {
  const pathSegments = parsed.pathname.split("/").filter(Boolean);
  const projectId = pathSegments.pop();
  if (!projectId || !/^[A-Za-z0-9_-]+$/.test(projectId)) {
    return undefined;
  }

  const publicKey = decodePublicKey(parsed.username);
  if (!publicKey) return undefined;

  const basePath = pathSegments.length > 0 ? `/${pathSegments.join("/")}` : "";
  const endpoint = new URL(`${parsed.origin}${basePath}/api/${projectId}/envelope/`);
  endpoint.search = new URLSearchParams({
    sentry_version: "7",
    sentry_key: publicKey,
  }).toString();
  return endpoint;
}

/**
 * Resolves the configured DSN to the Sentry envelope endpoint without
 * allowing request input to select an upstream host.
 */
export function resolveSentryEnvelopeEndpoint(
  dsn: string | undefined = configuredDsn(),
): URL | undefined {
  if (!dsn) return undefined;

  try {
    const parsed = new URL(dsn);
    return isUsableDsn(parsed) ? envelopeEndpoint(parsed) : undefined;
  } catch {
    return undefined;
  }
}

function decodePublicKey(username: string): string | undefined {
  try {
    const publicKey = decodeURIComponent(username);
    return publicKey || undefined;
  } catch {
    return undefined;
  }
}
