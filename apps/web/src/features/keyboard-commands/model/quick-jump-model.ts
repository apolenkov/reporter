import type { Role } from "@weeklyreport/shared";

type QuickJumpGroupKey = "pages" | "weeks" | "products" | "leads";

export interface QuickJumpOption {
  readonly id: string;
  readonly group: QuickJumpGroupKey;
  readonly label: string;
  readonly detail?: string | undefined;
  readonly href: string;
  /** Set when a product is picked for its next-week field. */
  readonly week?: "next" | undefined;
}

const QUICK_JUMP_GROUPS: readonly QuickJumpGroupKey[] = ["pages", "weeks", "products", "leads"];

export interface QuickJumpGroup {
  readonly group: QuickJumpGroupKey;
  readonly options: readonly QuickJumpOption[];
}

export function filterQuickJumpOptions(
  options: readonly QuickJumpOption[],
  query: string,
): readonly QuickJumpOption[] {
  const needle = query.trim().toLowerCase();
  if (needle === "") return options;
  return options.filter(
    (option) =>
      option.label.toLowerCase().includes(needle) ||
      (option.detail ?? "").toLowerCase().includes(needle),
  );
}

export function groupQuickJumpOptions(
  options: readonly QuickJumpOption[],
): readonly QuickJumpGroup[] {
  return QUICK_JUMP_GROUPS.flatMap((group) => {
    const grouped = options.filter((option) => option.group === group);
    return grouped.length === 0 ? [] : [{ group, options: grouped }];
  });
}

/** Existing report address for the role; no new route is introduced. */
export function reportHref(role: Role, reportId: string): string {
  const encoded = encodeURIComponent(reportId);
  if (role === "lead") return `/reporter/report/${encoded}`;
  if (role === "viewer") return `/reports/${encoded}`;
  return `/head/report/${encoded}`;
}

export function leadHref(role: Role, reportId: string, authorId: string): string {
  const author = encodeURIComponent(authorId);
  return `${reportHref(role, reportId)}?authorId=${author}&scope=lead#report-lead-${author}`;
}

export function productHref(role: Role, reportId: string, productId: string): string {
  if (role === "lead") {
    return `/reporter/report/${encodeURIComponent(reportId)}#product:${encodeURIComponent(productId)}`;
  }
  const base = reportHref(role, reportId);
  const hash = `#report-product-${encodeURIComponent(productId)}`;
  return role === "viewer" ? `${base}${hash}` : `${base}?scope=product${hash}`;
}

/** Path-segment report id for the report screens that already loaded a report. */
export function extractReportId(pathname: string): string | null {
  const match =
    /^\/reporter\/report\/([^/]+)/u.exec(pathname) ??
    /^\/head\/report\/([^/]+)/u.exec(pathname) ??
    /^\/reports\/([^/]+)/u.exec(pathname);
  if (!match) return null;
  const segment = decodeURIComponent(match[1] ?? "");
  return segment === "" || segment === "trends" ? null : segment;
}

export function uniqueById<T extends { readonly id: string }>(items: readonly T[]): readonly T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}
