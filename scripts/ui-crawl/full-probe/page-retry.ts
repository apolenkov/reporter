import { VISIT_ATTEMPTS } from "../constants.ts";
import type { Ctx } from "./logs.ts";

function summary(error: unknown): string {
  return error instanceof Error ? (error.message.split("\n")[0] ?? "failed") : "failed";
}

function trySignIn(ctx: Ctx): string | undefined {
  try {
    ctx.signIn();
    return undefined;
  } catch (error: unknown) {
    return summary(error);
  }
}

/** Signs in again after a failed attempt and describes both failures in one line. */
function recoverAttempt(ctx: Ctx, attempt: number, error: unknown): string {
  const detail = `page attempt ${attempt}: ${summary(error)}`;
  const signInError = trySignIn(ctx);
  return signInError === undefined ? detail : `${detail}; sign-in: ${signInError}`;
}

/** Retries page ownership without mixing findings from abandoned attempts into a successful result. */
export function retryPage<T>(
  ctx: Ctx,
  visit: () => T,
): Readonly<{ ok: true; value: T } | { ok: false; detail: string }> {
  const mark = ctx.findings.length;
  const failures: string[] = [];
  for (let attempt = 1; attempt <= VISIT_ATTEMPTS; attempt++) {
    try {
      return { ok: true, value: visit() };
    } catch (error: unknown) {
      ctx.findings.splice(mark);
      failures.push(recoverAttempt(ctx, attempt, error));
    }
  }
  return { ok: false, detail: failures.join("; ") };
}
