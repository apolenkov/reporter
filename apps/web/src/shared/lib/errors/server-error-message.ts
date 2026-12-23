import type { AppLocale } from "../../../i18n/config";
import { createTranslatorFor } from "../../../i18n/translate";
import { translateExactServerMessage } from "./server-error-catalog";
import { translateServerMessagePattern } from "./server-error-patterns";

export interface ServerErrorInfo {
  readonly trpcCode: string | null;
  readonly httpStatus: number | null;
}

const HTTP_BAD_REQUEST = 400;
const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const HTTP_TOO_MANY_REQUESTS = 429;

// A refusal whose text is unknown gets a neutral phrase instead of guessing
// the cause from a status that covers several different failures.
function phraseByCode(
  info: ServerErrorInfo,
  t: ReturnType<typeof createTranslatorFor<"serverErrors">>,
): string {
  if (info.trpcCode === "TOO_MANY_REQUESTS" || info.httpStatus === HTTP_TOO_MANY_REQUESTS) {
    return t("tooManyRequests");
  }
  if (info.trpcCode === "UNAUTHORIZED" || info.httpStatus === HTTP_UNAUTHORIZED) {
    return t("unauthorized");
  }
  if (info.trpcCode === "NOT_FOUND" || info.httpStatus === HTTP_NOT_FOUND) {
    return t("notFound");
  }
  if (
    info.trpcCode === "FORBIDDEN" ||
    info.trpcCode === "CONFLICT" ||
    info.trpcCode === "BAD_REQUEST" ||
    info.httpStatus === HTTP_FORBIDDEN ||
    info.httpStatus === HTTP_CONFLICT ||
    info.httpStatus === HTTP_BAD_REQUEST
  ) {
    return t("rejected");
  }
  return t("unknown");
}

/** A translated fixed server refusal, or null when the text is not known. */
export function translateKnownServerMessage(message: string, locale: AppLocale): string | null {
  const trimmed = message.trim();
  if (trimmed.length === 0) return null;
  const t = createTranslatorFor(locale, "serverErrors");
  return translateExactServerMessage(trimmed, t) ?? translateServerMessagePattern(trimmed, t);
}

/** A readable refusal for one server message, in the reader's language. */
export function localizeServerMessage(
  message: string,
  info: ServerErrorInfo,
  locale: AppLocale,
): string {
  const trimmed = message.trim();
  if (trimmed.length === 0) return "";
  const known = translateKnownServerMessage(trimmed, locale);
  if (known !== null) return known;
  return phraseByCode(info, createTranslatorFor(locale, "serverErrors"));
}
