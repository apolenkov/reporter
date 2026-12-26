import { useEffect, useRef } from "react";

import { useJumpTarget } from "../../../../../shared/hooks/browser/use-jump-target";
import { revealAndFocus } from "../../../../../shared/ui/feedback/reveal-and-focus";
import type { ReadyWeeklyReportPage } from "../weekly-report-page/weekly-report-page.types";

const PRODUCT_ANCHOR = "report-product-";
const LEAD_ANCHOR = "report-lead-";

type JumpPage = Pick<
  ReadyWeeklyReportPage,
  "portfolio" | "accordion" | "activitySections" | "submittedOnly" | "handlers"
>;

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

const RISK_ANCHOR = "report-risk-";

function revealRisk(target: HTMLElement) {
  const panel = target.closest<HTMLElement>('[data-print-expand="true"]');
  // Keep transitions off through the layout read performed by scrollIntoView.
  // The next manual toggle should animate normally.
  if (panel) panel.dataset.riskJump = "instant";
  revealAndFocus(target, {
    focusOptions: { preventScroll: true },
    scrollOptions: { block: "center" },
  });
  queueMicrotask(() => {
    panel?.removeAttribute("data-risk-jump");
  });
}

function useRiskJump(page: JumpPage) {
  const handled = useRef<string | null>(null);
  useEffect(() => {
    const anchor = window.location.hash.slice(1);
    if (!anchor.startsWith(RISK_ANCHOR) || handled.current === anchor) return;
    const target = document.getElementById(anchor);
    if (target) {
      handled.current = anchor;
      revealRisk(target);
      return;
    }
    const id = anchor.slice(RISK_ANCHOR.length);
    const hidden =
      page.submittedOnly &&
      page.activitySections.some(
        (section) => section.status !== "submitted" && section.risks.some((risk) => risk.id === id),
      );
    if (hidden) page.handlers.setSubmissionFilter("all");
  }, [page]);
}

// A jump to a draft goes the way an overview card does: all sections, then focus.
export function useReportJump(page: JumpPage, navigate: (targetId: string) => void): void {
  useRiskJump(page);
  useJumpTarget((targetId) => {
    const overviewId = filteredTarget(targetId, page);
    if (overviewId !== null) navigate(overviewId);
  });
}
