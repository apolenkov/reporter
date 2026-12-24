const SAFE_REDIRECT_SENTINEL_ORIGIN = "https://app.invalid";

// An encoded slash, backslash or percent sign makes another address once decoded again.
const ENCODED_SEPARATOR = /%(?:2f|5c|25)/i;

// Accept only same-origin relative `next` paths (SSR-safe sentinel origin): one leading
// slash, no scheme or host. Invalid input falls back to the role default.
export function sanitizeNext(value: string | null, fallback: string): string {
  if (!value?.startsWith("/") || /^\/[\\/]/.test(value)) return fallback;
  try {
    const resolved = new URL(value, SAFE_REDIRECT_SENTINEL_ORIGIN);
    if (resolved.origin !== SAFE_REDIRECT_SENTINEL_ORIGIN) return fallback;
    // Check the NORMALIZED pathname: WHATWG dot-segment resolution turns
    // '/.//evil.com' (and %-encoded/backslash variants) into '//evil.com',
    // which would leave the origin check passing while the result is a
    // protocol-relative off-origin redirect.
    const { pathname } = resolved;
    if (pathname.startsWith("//") || ENCODED_SEPARATOR.test(pathname)) return fallback;
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return fallback;
  }
}
