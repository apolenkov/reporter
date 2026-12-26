import { redirect } from "next/navigation";
import type { JSX } from "react";

import { LEAD_PREVIEW_ROUTE_ROLES } from "../../../../../../shared/model/route-role-policy";
import { pageMetadata } from "../../../../../../shared/server/organization/page-metadata";
import { RoleGate } from "../../../../../../shared/ui/auth-runtime/role-gate";
import { LEAD_REPORT_ROUTE } from "../../../../../../shared/ui/navigation/nav-links/nav-links";

export const generateMetadata = pageMetadata("leadPreview");

interface Props {
  readonly params: Promise<{ reportId: string }>;
}

function previewReportHref(reportId: string): string {
  return `${LEAD_REPORT_ROUTE}/${encodeURIComponent(reportId)}?step=preview`;
}

function LeadPreviewRedirect({ reportId }: { readonly reportId: string }): JSX.Element {
  redirect(previewReportHref(reportId));
}

// The old standalone section preview is gone: the report overview owns Step 3
// (or its read-only overview for a submitted section) and receives the lead.
export default async function LeadReportPreviewPage({ params }: Props): Promise<JSX.Element> {
  const { reportId } = await params;

  return (
    <RoleGate allowedRoles={LEAD_PREVIEW_ROUTE_ROLES}>
      <LeadPreviewRedirect reportId={reportId} />
    </RoleGate>
  );
}
