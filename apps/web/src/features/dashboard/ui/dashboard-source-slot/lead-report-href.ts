import { HEAD_REPORT_ROUTE } from "../../../../shared/ui/navigation/nav-links/nav-links";

export function reportHref(reportId: string, leadId: string): string {
  return `${HEAD_REPORT_ROUTE}/${encodeURIComponent(reportId)}?authorId=${encodeURIComponent(leadId)}`;
}
