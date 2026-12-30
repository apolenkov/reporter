import { type AdminActionLogEvent, formatOrganizationMomentWithYear } from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";
import { createTranslatorFor } from "../../../i18n/translate";

// Renders on the organization clock with the year for older records;
// unparseable values render as a hyphen sentinel in the log table.
export function formatTimestamp(value: string, locale: AppLocale, timeZone: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return formatOrganizationMomentWithYear(date, timeZone, { locale });
}

const SHORT_ID_TAIL = 8;
const SHORT_ID_MAX = 16;

// Actor ids the API writes for events that no person made.
const ACTOR_LABEL_KEYS = {
  system: "actionLog.actorSystem",
  anonymous: "actionLog.actorAnonymous",
} as const;

/**
 * Words for a record's actor, so that no raw id stands where a name belongs.
 * A `null` name means the loaded directory has no such person; `undefined`
 * means the directory itself has not loaded.
 */
export function actorLabel(
  userId: string,
  userName: string | null | undefined,
  locale: AppLocale,
): string {
  if (userName) return userName;
  const t = createTranslatorFor(locale, "adminOps");
  if (userId === "system" || userId === "anonymous") return t(ACTOR_LABEL_KEYS[userId]);
  return userName === null ? t("actionLog.actorDeleted") : t("actionLog.actorUnknown");
}

/** Keeps the distinctive tail of a long id; the full value belongs in a title or copy action. */
export function shortId(value: string): string {
  return value.length <= SHORT_ID_MAX ? value : `…${value.slice(-SHORT_ID_TAIL)}`;
}

const graphemeSegmenter = new Intl.Segmenter(undefined, {
  granularity: "grapheme",
});

// `max` stays a UTF-16 code-unit budget for display width; whole graphemes are
// accumulated until the next one would cross `max - 1`, so an emoji or a
// combining sequence is never halved into a lone surrogate.
export function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  const graphemes = [...graphemeSegmenter.segment(value)];
  const firstOver = graphemes.find(({ segment, index }) => index + segment.length > max - 1);
  return `${value.slice(0, firstOver?.index ?? 0).trimEnd()}…`;
}

export function statusLabel(
  value: AdminActionLogEvent["status"],
  locale: AppLocale = "en",
): string {
  const t = createTranslatorFor(locale, "adminOps");
  return value === "success" ? t("actionLog.statusSuccess") : t("actionLog.statusFail");
}

export const PROCEDURE_LABEL_KEYS = {
  "admin.updateSettings": "actionLog.procedures.adminUpdateSettings",
  "admin.updateOrganization": "actionLog.procedures.adminUpdateOrganization",
  "admin.saveUser": "actionLog.procedures.adminSaveUser",
  "admin.deleteUser": "actionLog.procedures.adminDeleteUser",
  "admin.deactivateUser": "actionLog.procedures.adminDeactivateUser",
  "admin.activateUser": "actionLog.procedures.adminActivateUser",
  "admin.saveReportingGroup": "actionLog.procedures.adminSaveReportingGroup",
  "admin.archiveReportingGroup": "actionLog.procedures.adminArchiveReportingGroup",
  "admin.saveProject": "actionLog.procedures.adminSaveProject",
  "admin.deleteProject": "actionLog.procedures.adminDeleteProject",
  "admin.saveStageAssignment": "actionLog.procedures.adminSaveStageAssignment",
  "admin.deleteStageAssignment": "actionLog.procedures.adminDeleteStageAssignment",
  "admin.attachProductToGroup": "actionLog.procedures.adminAttachProductToGroup",
  "admin.detachProductFromGroup": "actionLog.procedures.adminDetachProductFromGroup",
  "admin.archivePeriod": "actionLog.procedures.adminArchivePeriod",
  "admin.unarchivePeriod": "actionLog.procedures.adminUnarchivePeriod",
  "admin.deleteReport": "actionLog.procedures.adminDeleteReport",
  "admin.createPeriodManual": "actionLog.procedures.adminCreatePeriodManual",
  "admin.updatePeriodManual": "actionLog.procedures.adminUpdatePeriodManual",
  "admin.savePolicy": "actionLog.procedures.adminSavePolicy",
  "admin.removePolicy": "actionLog.procedures.adminRemovePolicy",
  "admin.respondReopenRequest": "actionLog.procedures.adminRespondReopenRequest",
  "admin.jobs.retryFailed": "actionLog.procedures.adminJobsRetryFailed",
  "admin.jobs.removeFailed": "actionLog.procedures.adminJobsRemoveFailed",
  "admin.jobs.retryPdfRecovery": "actionLog.procedures.adminJobsRetryPdfRecovery",
  "admin.aiProvider.save": "actionLog.procedures.adminAiProviderSave",
  "admin.aiProvider.test": "actionLog.procedures.adminAiProviderTest",
  "admin.aiProvider.activate": "actionLog.procedures.adminAiProviderActivate",
  "admin.aiProvider.disable": "actionLog.procedures.adminAiProviderDisable",
  "admin.aiProvider.restore": "actionLog.procedures.adminAiProviderRestore",
  "admin.aiProvider.discard": "actionLog.procedures.adminAiProviderDiscard",
  "admin.aiPrompts.draft": "actionLog.procedures.adminAiPromptsDraft",
  "admin.aiPrompts.activate": "actionLog.procedures.adminAiPromptsActivate",
  "admin.aiPrompts.restore": "actionLog.procedures.adminAiPromptsRestore",
  "admin.aiPrompts.discard": "actionLog.procedures.adminAiPromptsDiscard",
  "reports.saveDraft": "actionLog.procedures.reportsSaveDraft",
  "reports.submit": "actionLog.procedures.reportsSubmit",
  "leadForm.assistant": "actionLog.procedures.leadFormAssistant",
  "leadForm.resolvePlan": "actionLog.procedures.leadFormResolvePlan",
  "leadForm.restorePlan": "actionLog.procedures.leadFormRestorePlan",
  "leadForm.promotePlan": "actionLog.procedures.leadFormPromotePlan",
  "leadForm.fillFrom": "actionLog.procedures.leadFormFillFrom",
  "leadForm.revoke": "actionLog.procedures.leadFormRevoke",
  "leadForm.revokeAllSubmitted": "actionLog.procedures.leadFormRevokeAllSubmitted",
  "leadForm.requestReopen": "actionLog.procedures.leadFormRequestReopen",
  "review.acknowledge": "actionLog.procedures.reviewAcknowledge",
  "review.comment": "actionLog.procedures.reviewComment",
  "review.deleteComment": "actionLog.procedures.reviewDeleteComment",
  "review.verdict": "actionLog.procedures.reviewVerdict",
  "review.leadItemComment": "actionLog.procedures.reviewLeadItemComment",
  "pdfExport.request": "actionLog.procedures.pdfExportRequest",
  "period.publish": "actionLog.procedures.periodPublish",
  "period.reopen": "actionLog.procedures.periodReopen",
  "reminders.dispatchPending": "actionLog.procedures.remindersDispatchPending",
  "archive.archiveReport": "actionLog.procedures.archiveArchiveReport",
  "archive.unarchiveReport": "actionLog.procedures.archiveUnarchiveReport",
  "dev.wipeAndReseed": "actionLog.procedures.devWipeAndReseed",
} as const;

// Background actions have no router mutation; they keep their own localizable
// labels while the mutation dictionary above stays exactly router-complete.
const BACKGROUND_PROCEDURE_LABEL_KEYS = {
  "review.returnedSectionEmail": "actionLog.procedures.reviewReturnedSectionEmail",
} as const;

const ALL_PROCEDURE_LABEL_KEYS = {
  ...PROCEDURE_LABEL_KEYS,
  ...BACKGROUND_PROCEDURE_LABEL_KEYS,
  // Historical entries must remain readable after the activity router retires.
  "projectActivity.create": "actionLog.procedures.projectActivityCreate",
  "projectActivity.update": "actionLog.procedures.projectActivityUpdate",
  "projectActivity.archive": "actionLog.procedures.projectActivityArchive",
  "projectActivity.attachLead": "actionLog.procedures.projectActivityAttachLead",
  "projectActivity.detachLead": "actionLog.procedures.projectActivityDetachLead",
} as const;

/** Localized operation label; unknown procedures get a generic label. */
export function procedureLabel(procedure: string, locale: AppLocale = "en"): string {
  const t = createTranslatorFor(locale, "adminOps");
  if (Object.hasOwn(ALL_PROCEDURE_LABEL_KEYS, procedure)) {
    return t(ALL_PROCEDURE_LABEL_KEYS[procedure as keyof typeof ALL_PROCEDURE_LABEL_KEYS]);
  }
  return t("actionLog.unknownProcedure");
}

/** Operation codes whose visible label contains the search text. */
export function matchingProcedureCodes(query: string, locale: AppLocale = "en"): string[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  return Object.keys(ALL_PROCEDURE_LABEL_KEYS).filter((procedure) =>
    procedureLabel(procedure, locale).toLowerCase().includes(needle),
  );
}

const REASON_LABEL_KEYS = {
  PARSE_ERROR: "actionLog.reasons.parseError",
  BAD_REQUEST: "actionLog.reasons.badRequest",
  INTERNAL_SERVER_ERROR: "actionLog.reasons.internalServerError",
  NOT_IMPLEMENTED: "actionLog.reasons.notImplemented",
  BAD_GATEWAY: "actionLog.reasons.badGateway",
  SERVICE_UNAVAILABLE: "actionLog.reasons.serviceUnavailable",
  GATEWAY_TIMEOUT: "actionLog.reasons.gatewayTimeout",
  UNAUTHORIZED: "actionLog.reasons.unauthorized",
  PAYMENT_REQUIRED: "actionLog.reasons.paymentRequired",
  FORBIDDEN: "actionLog.reasons.forbidden",
  NOT_FOUND: "actionLog.reasons.notFound",
  METHOD_NOT_SUPPORTED: "actionLog.reasons.methodNotSupported",
  TIMEOUT: "actionLog.reasons.timeout",
  CONFLICT: "actionLog.reasons.conflict",
  PRECONDITION_FAILED: "actionLog.reasons.preconditionFailed",
  PAYLOAD_TOO_LARGE: "actionLog.reasons.payloadTooLarge",
  UNSUPPORTED_MEDIA_TYPE: "actionLog.reasons.unsupportedMediaType",
  UNPROCESSABLE_CONTENT: "actionLog.reasons.unprocessableContent",
  PRECONDITION_REQUIRED: "actionLog.reasons.preconditionRequired",
  TOO_MANY_REQUESTS: "actionLog.reasons.tooManyRequests",
  CLIENT_CLOSED_REQUEST: "actionLog.reasons.clientClosedRequest",
} as const;

type ReasonCode = keyof typeof REASON_LABEL_KEYS;

/** Localized failure explanation; unknown codes get a generic label. */
export function reasonLabel(reason: string, locale: AppLocale = "en"): string {
  const t = createTranslatorFor(locale, "adminOps");
  if (Object.hasOwn(REASON_LABEL_KEYS, reason)) {
    return t(REASON_LABEL_KEYS[reason as ReasonCode]);
  }
  return t("actionLog.unknownReason");
}

export { copyToClipboard } from "../../../shared/lib/runtime/clipboard";
