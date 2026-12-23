import type { useQueryClient } from "@tanstack/react-query";
import type { Role } from "@weeklyreport/shared";

import type { useTRPC } from "../../../shared/lib/trpc/trpc-context";
import {
  activeSection,
  formSection,
  overviewSection,
  type ReportSectionLike,
  weeklyReport,
} from "../model/quick-jump-cache";
import { leadHref, productHref, type QuickJumpOption, uniqueById } from "../model/quick-jump-model";

export interface QuickJumpCache {
  readonly queryClient: ReturnType<typeof useQueryClient>;
  readonly trpc: ReturnType<typeof useTRPC>;
}

interface ReportContent {
  readonly role: Role;
  readonly reportId: string;
  readonly sections: readonly ReportSectionLike[];
  readonly products: readonly { readonly productId: string; readonly productName: string }[];
}

function productsOfReport({ sections, products }: ReportContent) {
  const sectionProducts = sections.flatMap((section) =>
    section.projects.map((project) => ({
      id: project.projectId,
      productId: project.projectId,
      productName: project.projectName,
    })),
  );
  return uniqueById([
    ...products.map((product) => ({
      id: product.productId,
      productId: product.productId,
      productName: product.productName,
    })),
    ...sectionProducts,
  ]);
}

// A lead's report holds only their own section, so there is no one to jump to.
function leadsOfReport({ role, sections }: ReportContent) {
  if (role === "lead") return [];
  return uniqueById(sections.map((section) => ({ ...section, id: section.authorId })));
}

function reportContentOptions(content: ReportContent): readonly QuickJumpOption[] {
  const { role, reportId } = content;
  return [
    ...productsOfReport(content).map((product) => ({
      id: `product:${product.productId}`,
      group: "products" as const,
      label: product.productName,
      href: productHref(role, reportId, product.productId),
    })),
    ...leadsOfReport(content).map((lead) => ({
      id: `lead:${lead.authorId}`,
      group: "leads" as const,
      label: lead.authorName,
      href: leadHref(role, reportId, lead.authorId),
    })),
  ];
}

type ReportRequest = QuickJumpCache & { readonly role: Role; readonly reportId: string };

function compiledReportOptions({ role, reportId, queryClient, trpc }: ReportRequest) {
  const latest = queryClient
    .getQueriesData({ queryKey: trpc.weeklyReport.get.pathFilter().queryKey })
    .map(([, data]) => weeklyReport(data))
    .find((report) => report?.reportId === reportId);
  if (!latest) return [];
  return reportContentOptions({
    role,
    reportId,
    sections: latest.leadSections,
    products: latest.portfolioOverview,
  });
}

function cachedSections<T>(
  queries: readonly (readonly [unknown, unknown])[],
  read: (data: unknown) => T | null | undefined,
): T[] {
  return queries.flatMap(([, data]) => {
    const section = read(data);
    return section ? [section] : [];
  });
}

function leadSections({ reportId, queryClient, trpc }: ReportRequest) {
  const overviewSections = cachedSections(
    queryClient.getQueriesData({ queryKey: trpc.leadForm.statusOverview.pathFilter().queryKey }),
    overviewSection,
  );
  const formSections = cachedSections(
    queryClient.getQueriesData({ queryKey: trpc.leadForm.byPeriod.pathFilter().queryKey }),
    formSection,
  );
  const activeSections = cachedSections(
    queryClient.getQueriesData({ queryKey: trpc.reports.getActive.pathFilter().queryKey }),
    activeSection,
  );
  return uniqueById(
    [...overviewSections, ...formSections, ...activeSections]
      .filter((section) => section.reportId === undefined || section.reportId === reportId)
      .map((section) => ({ ...section, id: `${section.authorId}:${section.reportId ?? ""}` })),
  );
}

export function reportOptionsFromCache(request: ReportRequest): readonly QuickJumpOption[] {
  const { role, reportId } = request;
  if (role !== "lead") return compiledReportOptions(request);
  return reportContentOptions({ role, reportId, sections: leadSections(request), products: [] });
}
