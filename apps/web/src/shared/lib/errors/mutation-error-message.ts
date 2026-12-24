import { TRPCClientError } from "@trpc/client";
import { ADMIN_RECORD_CHANGED_MESSAGE } from "@weeklyreport/shared";
import { toast } from "sonner";

import { readBrowserLocale } from "../../../i18n/browser-locale";
import { formatClientErrorMessage, getClientErrorDetails } from "./client-error-reporting";
import { hasLocalizedErrorMessage } from "./client-message-error";
import { translateKnownServerMessage } from "./server-error-message";

// A tRPC input-validation rejection reaches the client as the ZodError's own
// `.message` — a JSON issues array like `[{"code":"too_big",...}]`. Domain
// BAD_REQUESTs carry curated messages, so only the JSON shape is replaced.
function isRawValidationIssues(message: string): boolean {
  if (!message.trimStart().startsWith("[")) return false;
  try {
    return Array.isArray(JSON.parse(message));
  } catch {
    return false;
  }
}

// A write port wraps the request error in its own; the request says what happened.
function requestErrorOf(error: Error): Error {
  if (error instanceof TRPCClientError) return error;
  return error.cause instanceof Error ? error.cause : error;
}

// "Could not save. Try again." names the action first and then advises. The
// server notice brings its own advice, so only the action goes in front of it.
// A dot after a single capital belongs to a person's initials, not to a sentence.
function actionOnly(actionFailure: string): string {
  return actionFailure.split(/(?<![\s(.]\p{Lu}\.)(?<=[.!?])\s/u, 1)[0] ?? actionFailure;
}

/** Early refusals that never reach the message translation; null means continue. */
function guardedFailureText(error: Error, actionFailure: string): string | null {
  const { isInternal, isUnreachable } = getClientErrorDetails(error);
  if (isUnreachable) {
    return formatClientErrorMessage(actionOnly(actionFailure), error, readBrowserLocale());
  }
  // Internal server errors carry technical text (stack fragments, Prisma codes)
  // that is never curated for display.
  if (isRawValidationIssues(error.message) || isInternal) return actionFailure;
  // The server's English conflict marker stays out of the screen; the
  // localized action prefix carries the failure.
  if (error.message === ADMIN_RECORD_CHANGED_MESSAGE) return actionFailure;
  return null;
}

export function mutationErrorMessage(failure: unknown, actionFailure: string): string {
  if (!(failure instanceof Error)) return actionFailure;
  const error = requestErrorOf(failure);
  // An empty message names nothing, so the action stands alone.
  if (!error.message.trim()) return actionFailure;
  const guarded = guardedFailureText(error, actionFailure);
  if (guarded !== null) return guarded;
  if (hasLocalizedErrorMessage(error)) return error.message;
  // An unknown refusal keeps the named action instead of a guessed cause.
  return translateKnownServerMessage(error.message, readBrowserLocale()) ?? actionFailure;
}

// The reason a confirmed action failed, for the dialog that stays open with it.
export function mutationFailure(error: unknown, actionFailure: string): string | undefined {
  return error ? mutationErrorMessage(error, actionFailure) : undefined;
}

// Toasts the reason a mutation failed, with the action's own fallback line.
export function toastMutationError(fallbackMessage: string) {
  return (error: unknown): void => {
    toast.error(mutationErrorMessage(error, fallbackMessage));
  };
}
