// @vitest-environment jsdom
//
// Head shell routes document actions and context controls into the report
// chrome, plus a header context label beside the title.

import "@testing-library/jest-dom/vitest";

import type { JSX, ReactNode } from "react";
import { vi } from "vitest";

import type { ReportPageControls } from "../report-page/report-page-controls";
import { ReportPageHeader } from "../report-page/report-page-header";
import { ReportPageTabs } from "../report-page/report-page-tabs";

// The PeriodNavigator (rendered in the toolbar) reads these. Pathname is
// overridden per-test below to point at the addressed head report week.
const mockPathname = vi.fn(() => "/head/report");
const mockSearchParams = vi.fn(() => new URLSearchParams());
const mockReplace = vi.fn();

// Branch the mock on queryKey: compiledHistory vs weeklyReport.get shapes.

const TEST_REPORT_ID = "test-report-001";
export { mockPathname, mockReplace, mockSearchParams, TEST_REPORT_ID };

/** The report page without its data: the real header and tabs over the shell's controls. */
export function WeeklyReportPageStub({
  exportAction,
  controls,
  reviewIntent,
  authorId,
}: {
  readonly exportAction?: ReactNode;
  readonly controls?: ReportPageControls | undefined;
  readonly reviewIntent?: boolean | undefined;
  readonly authorId?: string | undefined;
}): JSX.Element {
  return (
    <div
      data-testid="weekly-report-page-stub"
      data-review-intent={String(reviewIntent)}
      data-author-id={authorId}
    >
      <ReportPageHeader
        periodStart={undefined}
        periodLabel="Summary report"
        controls={controls}
        status={{ periodStatus: "open", archived: false, submitted: 0, total: 0 }}
        hint={undefined}
        actions={exportAction}
      />
      <ReportPageTabs controls={controls} review={undefined} />
    </div>
  );
}
