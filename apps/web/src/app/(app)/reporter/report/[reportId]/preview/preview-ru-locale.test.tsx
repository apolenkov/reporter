// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../../../i18n/provider";

vi.mock("../../../../../../shared/ui/auth-runtime/role-gate", () => ({
  RoleGate: ({ children }: { readonly children: ReactNode }) => children,
}));

vi.mock("../../../../../../features/report-pages", () => ({
  LeadSectionPreviewAuth: ({ reportId }: { readonly reportId: string }) => (
    <div data-testid="lead-section-preview" data-report-id={reportId} />
  ),
}));

import LeadReportPreviewPage from "./page";

describe("Reporter preview route Russian locale", () => {
  it("renders preview eyebrow, subtitle, and back link in Russian", async () => {
    const page = await LeadReportPreviewPage({
      params: Promise.resolve({ reportId: "a0000000-0000-4000-8000-000000000001" }),
    });

    render(<I18nProvider initialLocale="ru">{page}</I18nProvider>);

    expect(screen.getByText("Просмотр раздела")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Ваш раздел в том виде, в котором он попадает в сводный отчёт руководителя.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "← Вернуться к форме" })).toBeInTheDocument();
  });
});
