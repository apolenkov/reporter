import "server-only";

import { headers } from "next/headers";

/**
 * The client-IP chain Caddy sent to this web server. When Caddy did not send
 * one, leave it absent instead of inventing a value.
 */
export async function forwardedForHeader(): Promise<string | undefined> {
  const value = (await headers()).get("x-forwarded-for");
  return value ?? undefined;
}
