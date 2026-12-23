"use client";

import { TRPCClientError } from "@trpc/client";

import type { AppLocale } from "../../../i18n/config";
import { createTranslatorFor } from "../../../i18n/translate";
import { hasLocalizedErrorMessage } from "./client-message-error";
import { localizeServerMessage } from "./server-error-message";

export type ClientErrorContext = Readonly<Record<string, unknown>>;

export type ClientErrorDetails = Readonly<{
  requestId: string | null;
  httpStatus: number | null;
  trpcCode: string | null;
  isInternal: boolean;
  // Any 4xx is deterministic for retry policy, including 401/403/429.
  isDeterministicClientError: boolean;
  // Invalid-link errors must replace raw Zod/UUID messages before user display;
  // other 4xx messages remain specific to their auth/rate-limit failure.
  isInvalidLink: boolean;
  /** No tRPC answer came back: the network failed, or a proxy answered with something other than JSON. */
  isUnreachable: boolean;
}>;

const CLIENT_ERROR_STATUS_MIN = 400;
const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const SERVER_ERROR_STATUS_MIN = 500;
const INVALID_LINK_TRPC_CODES = new Set(["BAD_REQUEST", "NOT_FOUND"]);
const INVALID_LINK_HTTP_STATUSES = new Set([HTTP_BAD_REQUEST, HTTP_NOT_FOUND]);

function computeIsDeterministicClientError(
  httpStatus: number | null,
  trpcCode: string | null,
): boolean {
  const is4xxStatus =
    httpStatus !== null &&
    httpStatus >= CLIENT_ERROR_STATUS_MIN &&
    httpStatus < SERVER_ERROR_STATUS_MIN;
  const isClientCode = trpcCode !== null && INVALID_LINK_TRPC_CODES.has(trpcCode);
  return is4xxStatus || isClientCode;
}

function computeIsInvalidLink(httpStatus: number | null, trpcCode: string | null): boolean {
  const isInvalidStatus = httpStatus !== null && INVALID_LINK_HTTP_STATUSES.has(httpStatus);
  const isInvalidCode = trpcCode !== null && INVALID_LINK_TRPC_CODES.has(trpcCode);
  return isInvalidStatus || isInvalidCode;
}

export type ClientErrorLogEntry = Readonly<{
  event: string;
  message: string;
  name: string | null;
  context: ClientErrorContext;
}>;

function readResponseHeader(response: unknown, name: string): string | null {
  if (!response || typeof response !== "object") return null;
  const headers = (response as { headers?: unknown }).headers;
  if (!headers || typeof headers !== "object") return null;
  const get = (headers as { get?: unknown }).get;
  if (typeof get !== "function") return null;
  const value: unknown = get.call(headers, name);
  return typeof value === "string" && value.trim() ? value : null;
}

function readErrorData(error: unknown): Record<string, unknown> | null {
  if (!(error instanceof TRPCClientError)) return null;
  const data: unknown = error.data;
  return data && typeof data === "object" ? (data as Record<string, unknown>) : null;
}

function readErrorMeta(error: unknown): Record<string, unknown> | null {
  if (!(error instanceof TRPCClientError)) return null;
  const meta: unknown = error.meta;
  return meta && typeof meta === "object" ? (meta as Record<string, unknown>) : null;
}

function readStringProperty(value: Record<string, unknown> | null, key: string): string | null {
  const property = value?.[key];
  return typeof property === "string" ? property : null;
}

function readNumberProperty(value: Record<string, unknown> | null, key: string): number | null {
  const property = value?.[key];
  return typeof property === "number" ? property : null;
}

function computeIsInternal(
  trpcCode: string | null,
  httpStatus: number | null,
  message: string,
): boolean {
  return (
    trpcCode === "INTERNAL_SERVER_ERROR" ||
    (httpStatus !== null && httpStatus >= SERVER_ERROR_STATUS_MIN) ||
    message === "Unexpected error"
  );
}

// The words of a browser for a request that got no response.
const TRANSPORT_FAILURE_MESSAGES = new Set([
  "Failed to fetch",
  "Load failed",
  "NetworkError when attempting to fetch resource.",
]);

// The client library's own words for an answer that is JSON but not from the API.
const FOREIGN_ANSWER_MESSAGES = new Set([
  "Unable to transform response from server",
  "Missing result",
]);

function computeIsUnreachable(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (TRANSPORT_FAILURE_MESSAGES.has(error.message)) return true;
  // The batch link drops the response here, so the cause is the only sign
  // of an answer that is not JSON.
  return (
    error instanceof TRPCClientError &&
    readErrorData(error) === null &&
    (error.cause instanceof SyntaxError ||
      error.cause instanceof TypeError ||
      FOREIGN_ANSWER_MESSAGES.has(error.message))
  );
}

export function getClientErrorDetails(error: unknown): ClientErrorDetails {
  const data = readErrorData(error);
  const meta = readErrorMeta(error);
  const requestId =
    readStringProperty(data, "requestId") ?? readResponseHeader(meta?.response, "x-request-id");
  const httpStatus = readNumberProperty(data, "httpStatus");
  const trpcCode = readStringProperty(data, "code");
  const message = error instanceof Error ? error.message : "";
  const isInternal = computeIsInternal(trpcCode, httpStatus, message);

  const isDeterministicClientError =
    !isInternal && computeIsDeterministicClientError(httpStatus, trpcCode);
  const isInvalidLink = !isInternal && computeIsInvalidLink(httpStatus, trpcCode);

  return {
    requestId,
    httpStatus,
    trpcCode,
    isInternal,
    isDeterministicClientError,
    isInvalidLink,
    isUnreachable: computeIsUnreachable(error),
  };
}

function sentence(text: string): string {
  return /[.!?]$/u.test(text) ? text : `${text}.`;
}

interface ReportedMessageContext {
  prefix: string;
  error: unknown;
  details: ClientErrorDetails;
  locale: AppLocale;
}

function reportedMessage(context: ReportedMessageContext): string {
  const { prefix, error, details, locale } = context;
  if (!(error instanceof Error) || !error.message) return prefix;
  const translated = hasLocalizedErrorMessage(error)
    ? error.message
    : localizeServerMessage(
        error.message,
        { trpcCode: details.trpcCode, httpStatus: details.httpStatus },
        locale,
      );
  return translated ? `${prefix}: ${translated}` : prefix;
}

export function formatClientErrorMessage(
  prefix: string,
  error: unknown,
  locale: AppLocale = "en",
): string {
  const t = createTranslatorFor(locale, "common");
  const details = getClientErrorDetails(error);
  const ref = details.requestId ? t("clientErrors.reference", { id: details.requestId }) : "";

  if (details.isUnreachable) {
    return `${sentence(prefix)} ${t("clientErrors.unreachable")}`;
  }

  if (details.isInternal) {
    return `${prefix}.${ref}`;
  }

  // Validation / not-found errors carry a raw Zod issues array (with the UUID
  // `pattern` regex) in `error.message`; never echo it. Show a clean message.
  // Other 4xx (401/403/429) keep their own message and fall through.
  if (details.isInvalidLink) {
    return `${prefix}: ${t("clientErrors.invalidLink")}`;
  }

  const message = reportedMessage({ prefix, error, details, locale });
  return `${ref ? sentence(message) : message}${ref}`;
}

export function buildClientErrorLogEntry(
  event: string,
  error: unknown,
  context: ClientErrorContext = {},
): ClientErrorLogEntry {
  const details = getClientErrorDetails(error);
  const enrichedContext = {
    ...context,
    ...(details.requestId ? { requestId: details.requestId } : {}),
    ...(details.httpStatus !== null ? { httpStatus: details.httpStatus } : {}),
    ...(details.trpcCode ? { trpcCode: details.trpcCode } : {}),
  };

  if (error instanceof Error) {
    return {
      event,
      message: error.message,
      name: error.name,
      context: enrichedContext,
    };
  }

  return {
    event,
    message: typeof error === "string" ? error : String(error),
    name: null,
    context: enrichedContext,
  };
}

export function logClientError(
  event: string,
  error: unknown,
  context: ClientErrorContext = {},
): void {
  const entry = buildClientErrorLogEntry(event, error, context);
  if (error instanceof Error) {
    console.error(`[${event}] ${entry.message}`, error, entry.context);
    return;
  }
  console.error(`[${event}] ${entry.message}`, entry.context);
}
