import { useJumpTarget } from "../../../../../shared/hooks/browser/use-jump-target";
import type { ReadyWeeklyReportPage } from "../weekly-report-page/weekly-report-page.types";

const PRODUCT_ANCHOR = "report-product-";
const LEAD_ANCHOR = "report-lead-";

type JumpPage = Pick<ReadyWeeklyReportPage, "portfolio" | "accordion" | "activitySections">;

function draftLeadId(leadId: string, page: JumpPage): string | null {
  const draft = page.activitySections.some(
    (section) => section.authorId === leadId && section.status !== "submitted",
  );
  return draft ? leadId : null;
}

function unmountedProductId(productId: string, page: JumpPage): string | null {
  const withContent = page.portfolio.some(({ id, hasContent }) => id === productId && hasContent);
  const mounted = page.accordion.products.some(({ id }) => id === productId);
  return withContent && !mounted ? productId : null;
}

// The overview target of an anchor the submitted-only view keeps off the page.
function filteredTarget(targetId: string, page: JumpPage): string | null {
  if (targetId.startsWith(LEAD_ANCHOR)) {
    return draftLeadId(targetId.slice(LEAD_ANCHOR.length), page);
  }
  if (!targetId.startsWith(PRODUCT_ANCHOR)) return null;
  return unmountedProductId(targetId.slice(PRODUCT_ANCHOR.length), page);
}

// A jump to a draft goes the way an overview card does: all sections, then focus.
export function useReportJump(page: JumpPage, navigate: (targetId: string) => void): void {
  useJumpTarget((targetId) => {
    const overviewId = filteredTarget(targetId, page);
    if (overviewId !== null) navigate(overviewId);
  });
}
