import { MS_PER_SECOND } from "@weeklyreport/shared";
import { z } from "zod";

const RENEW_PATH = "/auth/renew";
const REQUEST_TIMEOUT_SECONDS = 15;
const REQUEST_TIMEOUT_MS = REQUEST_TIMEOUT_SECONDS * MS_PER_SECOND;
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
// Forbidden means the setup of the site refuses this page, so asking again cannot help.
const FINAL_REFUSALS: ReadonlySet<number> = new Set([HTTP_UNAUTHORIZED, HTTP_FORBIDDEN]);
const HTTP_SERVICE_UNAVAILABLE = 503;

/** When the session and the sign-in end, in milliseconds of this browser's clock. */
export const sessionEndsSchema = z.object({
  sessionEndsAt: z.number().positive(),
  signInEndsAt: z.number().positive(),
  /** How far this browser's clock is ahead of the server's; both ends already include it. */
  clockLead: z.number().default(0),
});
export type SessionEnds = z.infer<typeof sessionEndsSchema>;

export type RenewalOutcome =
  | { readonly status: "renewed"; readonly ends: SessionEnds }
  // The server will not renew this sign-in again.
  | { readonly status: "ended" }
  // The server may still name the end of the present session.
  | { readonly status: "failed"; readonly ends?: SessionEnds };

/** How far this browser's clock is ahead of the server's. */
function clockLead(response: Response): number {
  const serverTime = Date.parse(response.headers.get("date") ?? "");
  return Number.isNaN(serverTime) ? 0 : Date.now() - serverTime;
}

async function readEnds(response: Response): Promise<SessionEnds> {
  const lead = clockLead(response);
  const { sessionEndsAt, signInEndsAt } = sessionEndsSchema.parse(await response.json());
  return {
    sessionEndsAt: sessionEndsAt + lead,
    signInEndsAt: signInEndsAt + lead,
    clockLead: lead,
  };
}

async function readOutcome(response: Response): Promise<RenewalOutcome> {
  if (FINAL_REFUSALS.has(response.status)) return { status: "ended" };
  if (response.ok) return { status: "renewed", ends: await readEnds(response) };
  return response.status === HTTP_SERVICE_UNAVAILABLE
    ? { status: "failed", ends: await readEnds(response) }
    : { status: "failed" };
}

/** Asks the server for the next hour of the session; the cookie changes in the answer. */
export function requestRenewal(): Promise<RenewalOutcome> {
  return fetch(RENEW_PATH, {
    method: "POST",
    credentials: "include",
    headers: { "X-Session-Renew": "1" },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
    .then(readOutcome)
    .catch((): RenewalOutcome => ({ status: "failed" }));
}
