import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

const redirectSpy = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({ redirect: redirectSpy }));
vi.mock("../../../../../../shared/ui/auth-runtime/role-gate", () => ({
  RoleGate: ({ children }: { readonly children: ReactNode }) => children,
}));

import LeadReportPreviewPage from "../../../../../../app/(app)/reporter/report/[reportId]/preview/page";

describe("LeadReportPreviewPage", () => {
  it.each([
    ["report-001", "/reporter/report/report-001?step=preview"],
    ["report/with space", "/reporter/report/report%2Fwith%20space?step=preview"],
  ])("redirects the preview address of %s to the addressed report", async (reportId, href) => {
    redirectSpy.mockClear();
    render(await LeadReportPreviewPage({ params: Promise.resolve({ reportId }) }));

    expect(redirectSpy).toHaveBeenCalledWith(href);
  });
});
