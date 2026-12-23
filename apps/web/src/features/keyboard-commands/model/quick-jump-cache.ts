import type { CompiledHistoryEntry, MyHistoryEntry } from "@weeklyreport/shared";

// Shapes of the cache entries the palette reads; anything else counts as absent.
export function myHistoryItems(data: unknown): readonly MyHistoryEntry[] {
  if (data === undefined || data === null || typeof data !== "object") return [];
  const record = data as { readonly items?: unknown; readonly pages?: unknown };
  if (Array.isArray(record.items)) return record.items as readonly MyHistoryEntry[];
  if (Array.isArray(record.pages)) {
    const pages = record.pages as readonly { readonly items?: readonly MyHistoryEntry[] }[];
    return pages.flatMap((page) => page.items ?? []);
  }
  return [];
}

export function compiledEntries(data: unknown): readonly CompiledHistoryEntry[] {
  if (data === undefined || data === null || typeof data !== "object") return [];
  const record = data as { readonly entries?: unknown };
  return Array.isArray(record.entries) ? (record.entries as readonly CompiledHistoryEntry[]) : [];
}

export function activeReportId(data: unknown): string | null {
  if (data === undefined || data === null || typeof data !== "object") return null;
  const record = data as { readonly reportId?: unknown };
  return typeof record.reportId === "string" ? record.reportId : null;
}

export interface ReportSectionLike {
  readonly reportId?: string;
  readonly authorId: string;
  readonly authorName: string;
  readonly projects: readonly { readonly projectId: string; readonly projectName: string }[];
}

export function overviewSection(data: unknown): ReportSectionLike | null {
  if (data === undefined || data === null || typeof data !== "object") return null;
  const record = data as {
    readonly current?: { readonly section?: ReportSectionLike };
  };
  return record.current?.section ?? null;
}

export function formSection(data: unknown): ReportSectionLike | null {
  if (data === undefined || data === null || typeof data !== "object") return null;
  const record = data as { readonly section?: ReportSectionLike };
  return record.section ?? null;
}

interface WeeklyReportCacheShape {
  readonly status: string;
  readonly reportId: string;
  readonly portfolioOverview: readonly {
    readonly productId: string;
    readonly productName: string;
  }[];
  readonly leadSections: readonly ReportSectionLike[];
}

export function weeklyReport(data: unknown): WeeklyReportCacheShape | null {
  if (data === undefined || data === null || typeof data !== "object") return null;
  const record = data as Partial<WeeklyReportCacheShape>;
  return record.status === "active" && typeof record.reportId === "string"
    ? (record as WeeklyReportCacheShape)
    : null;
}

/** The lead's own section as the header reads it on every screen. */
export function activeSection(data: unknown): ReportSectionLike | null {
  if (data === undefined || data === null || typeof data !== "object") return null;
  const record = data as Partial<ReportSectionLike>;
  return typeof record.authorId === "string" && Array.isArray(record.projects)
    ? (record as ReportSectionLike)
    : null;
}
