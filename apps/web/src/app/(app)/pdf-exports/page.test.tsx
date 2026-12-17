// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("../../../features/pdf-export", () => ({
  PdfRecoverySection: () => <div data-testid="pdf-recovery-section" />,
}));

import { I18nProvider } from "../../../i18n/provider";
import PdfExportsPage from "./page";

describe("PdfExportsPage", () => {
  it("renders the shared recovery section on a focusable main target", () => {
    render(PdfExportsPage());

    expect(screen.getByTestId("pdf-recovery-section")).toBeInTheDocument();
    const main = screen.getByRole("main");
    expect(main).toHaveAttribute("id", "main-content");
    expect(main).toHaveAttribute("tabindex", "-1");
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1, name: "PDF exports" })).toBeInTheDocument();
  });

  it("renders the Russian page heading when the active locale is ru", () => {
    render(<I18nProvider initialLocale="ru">{PdfExportsPage()}</I18nProvider>);

    expect(screen.getByRole("heading", { level: 1, name: "Выгрузки PDF" })).toBeInTheDocument();
  });
});
