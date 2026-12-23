// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render } from "@testing-library/react";
import type { Role } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const redirectSpy = vi.hoisted(() => vi.fn());
const roleGateSpy = vi.hoisted(() =>
  vi.fn<(props: { allowedRoles: readonly Role[]; children: ReactNode }) => void>(),
);

vi.mock("next/navigation", () => ({ redirect: redirectSpy }));
vi.mock("../../../../../../shared/ui/auth-runtime/role-gate", () => ({
  RoleGate: (props: { allowedRoles: readonly Role[]; children: ReactNode }) => {
    roleGateSpy(props);
    return props.children;
  },
}));

import LeadReportPreviewPage from "./page";

const REPORT_ID = "a0000000-0000-4000-8000-000000000001";

describe("LeadReportPreviewPage — lead-only preview redirect", () => {
  beforeEach(() => {
    redirectSpy.mockClear();
    roleGateSpy.mockClear();
  });

  it("gates the preview to the lead role only", async () => {
    render(await LeadReportPreviewPage({ params: Promise.resolve({ reportId: REPORT_ID }) }));

    expect(roleGateSpy).toHaveBeenCalledTimes(1);
    expect(roleGateSpy.mock.lastCall?.[0].allowedRoles).toEqual(["lead"]);
  });

  it("redirects the preview address to the report overview Step 3", async () => {
    render(await LeadReportPreviewPage({ params: Promise.resolve({ reportId: REPORT_ID }) }));

    expect(redirectSpy).toHaveBeenCalledWith(`/reporter/report/${REPORT_ID}?step=preview`);
  });

  it("keeps the legacy preview content out of the preview address", async () => {
    const { container } = render(
      await LeadReportPreviewPage({ params: Promise.resolve({ reportId: REPORT_ID }) }),
    );

    expect(container).toBeEmptyDOMElement();
  });
});
