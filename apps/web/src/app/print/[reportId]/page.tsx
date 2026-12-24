// Registers both dictionaries for the server components of this route.
import "../../../i18n/messages";

import {
  DEFAULT_ORGANIZATION_IDENTITY,
  type OrganizationPublic,
  type Role,
} from "@weeklyreport/shared";
import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import type { JSX } from "react";

import { getPdfExportRender, getPrintRouteContext } from "../../../features/pdf-export/server";
import { resolveLocale } from "../../../i18n/config";
import { getOrgPublic } from "../../../shared/server/organization/get-org-public";
import { ErrorShell } from "./print-report-sections/print-report-shell";
import { PrintReportTemplate } from "./print-report-sections/print-report-template";

interface Props {
  params: Promise<{ reportId: string }>;
  searchParams: Promise<{ jobId?: string | string[] }>;
}

// Human bounce targets; lead → own report home (no per-report ownership check).
function humanRedirectPath(role: Role, reportId: string): string {
  switch (role) {
    case "head":
    case "admin":
      return `/head/report/${reportId}`;
    case "viewer":
      return `/reports/${reportId}`;
    case "lead":
      return "/reporter/report";
  }
}

// The transport fallback is a tenant-neutral placeholder, not a configured
// organization name; keep the former generic print title in that case.
function organizationNameForPrint(org: OrganizationPublic): string | undefined {
  const placeholder =
    org.shortName === DEFAULT_ORGANIZATION_IDENTITY.shortName &&
    org.fullName === DEFAULT_ORGANIZATION_IDENTITY.fullName;
  return placeholder ? undefined : org.fullName;
}

type PrintRouteContext = Awaited<ReturnType<typeof getPrintRouteContext>>;

// The job id of a worker request for exactly this report, otherwise null.
function workerJobId(
  ctx: PrintRouteContext,
  reportId: string,
  jobId: string | string[] | undefined,
): string | null {
  return ctx.isPdfExport &&
    ctx.pdfReportId === reportId &&
    typeof jobId === "string" &&
    ctx.pdfJobId === jobId
    ? jobId
    : null;
}

// The render read happens on the server so the ready marker lands in SSR
// markup — the renderer's wait must not rely on client hydration. A null
// read renders the error shell, which keeps the wait falsy until the
// renderer's own bounded timeout fails the attempt.
async function renderPdfExport(jobId: string, reportId: string): Promise<JSX.Element> {
  const [data, locale, organization] = await Promise.all([
    getPdfExportRender(jobId, reportId),
    getLocale().then(resolveLocale),
    getOrgPublic(),
  ]);
  return data === null ? (
    <ErrorShell reportId={reportId} locale={locale} />
  ) : (
    <PrintReportTemplate
      data={data}
      locale={locale}
      organizationName={organizationNameForPrint(organization)}
    />
  );
}

export default async function PrintReportPage({
  params,
  searchParams,
}: Props): Promise<JSX.Element> {
  const [{ reportId }, { jobId }, ctx] = await Promise.all([
    params,
    searchParams,
    getPrintRouteContext(),
  ]);

  // Worker check must come first: a worker token otherwise looks like a human
  // session. These redirects are UX only; pdfExportGuard is the data boundary.
  const renderJobId = workerJobId(ctx, reportId, jobId);
  if (renderJobId !== null) return renderPdfExport(renderJobId, reportId);

  // Destination varies by session role, so this must stay a temporary (307)
  // redirect — a permanent one lets a shared cache serve one role's target
  // to another.
  if (ctx.session) {
    redirect(humanRedirectPath(ctx.session.role, reportId));
  }

  // This route sits outside the proxy matcher, so the no-session bounce to
  // login is gated here instead (mirrors proxy.ts).
  const nextPath = `/print/${reportId}`;
  redirect(`/?next=${encodeURIComponent(nextPath)}`);
}
