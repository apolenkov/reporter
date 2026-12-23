import type { JSX } from "react";

import { LeadSectionPreviewAuth } from "../../../../../../features/report-pages";
import { LEAD_PREVIEW_ROUTE_ROLES } from "../../../../../../shared/model/route-role-policy";
import { pageMetadata } from "../../../../../../shared/server/organization/page-metadata";
import { RoleGate } from "../../../../../../shared/ui/auth-runtime/role-gate";
import { LeadReportPreviewHeader } from "./preview-header";

export const generateMetadata = pageMetadata("leadPreview");

interface Props {
  params: Promise<{ reportId: string }>;
}

// Lead-only: parent layout admits head/admin too; preview is own-authorId only.
export default async function LeadReportPreviewPage({ params }: Props): Promise<JSX.Element> {
  const { reportId } = await params;

  return (
    <RoleGate allowedRoles={LEAD_PREVIEW_ROUTE_ROLES}>
      <main id="main-content" tabIndex={-1} className="flex-1 bg-[var(--color-background)]">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <LeadReportPreviewHeader reportId={reportId} />

          <LeadSectionPreviewAuth reportId={reportId} />
        </div>
      </main>
    </RoleGate>
  );
}
