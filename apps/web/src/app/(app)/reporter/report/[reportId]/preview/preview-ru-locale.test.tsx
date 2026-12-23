// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../../../i18n/provider";

const redirectSpy = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ redirect: redirectSpy }));
vi.mock("../../../../../../shared/ui/auth-runtime/role-gate", () => ({
  RoleGate: ({ children }: { readonly children: ReactNode }) => children,
}));

import LeadReportPreviewPage from "./page";

describe("Reporter preview route", () => {
  it("redirects to the addressed report overview in the Russian locale too", async () => {
    redirectSpy.mockClear();
    const reportId = "a0000000-0000-4000-8000-000000000001";
    const page = await LeadReportPreviewPage({ params: Promise.resolve({ reportId }) });

    const { container } = render(<I18nProvider initialLocale="ru">{page}</I18nProvider>);

    expect(redirectSpy).toHaveBeenCalledWith(`/reporter/report/${reportId}?step=preview`);
    expect(container).toBeEmptyDOMElement();
    expect(
      screen.queryByText("Просмотр раздела · как видит руководитель (только чтение)"),
    ).toBeNull();
  });
});
