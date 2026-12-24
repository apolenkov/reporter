import { appLocaleSchema } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";

const ACTIVE_JOB_STORAGE_PREFIX = "weeklyreport:pdf-export:active";

export interface ActivePdfExportJob {
  readonly reportId: string;
  readonly jobId: string;
  // null: the job was stored before its language was recorded.
  readonly locale: AppLocale | null;
}

function activeJobStorageKey(reportId: string): string {
  return `${ACTIVE_JOB_STORAGE_PREFIX}:${reportId}`;
}

// Stored as "<locale>:<jobId>" so a reload keeps the language the PDF was
// requested in, whatever the interface language is by then.
export function readStoredActiveJob(reportId: string): ActivePdfExportJob | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = window.sessionStorage.getItem(activeJobStorageKey(reportId));
    if (stored === null) return null;
    const separator = stored.indexOf(":");
    const locale = appLocaleSchema.safeParse(stored.slice(0, Math.max(separator, 0)));
    return {
      reportId,
      jobId: stored.slice(separator + 1),
      locale: locale.success ? locale.data : null,
    };
  } catch {
    return null;
  }
}

export function storeActiveJob(reportId: string, jobId: string, locale: AppLocale): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(activeJobStorageKey(reportId), `${locale}:${jobId}`);
  } catch {
    // The live export still works when tab-scoped storage is unavailable.
  }
}

export function removeStoredActiveJob(reportId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(activeJobStorageKey(reportId));
  } catch {
    // Storage denial must not block terminal UI recovery.
  }
}
