import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import { SlideDensityControl } from "../slide-article-grid/slide-density-control";

describe("SlideDensityControl", () => {
  it("uses the neutral context-toggle token for the active segment", () => {
    render(<SlideDensityControl value="document" onChange={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Document" })).toHaveClass(
      "bg-[var(--color-toggle-active)]",
    );
  });

  it("uses the shared toolbar track height so it matches neighbouring segmented groups", () => {
    render(<SlideDensityControl value="document" onChange={vi.fn()} />);

    const group = screen.getByRole("group", { name: "Slide density" });
    expect(group).toHaveClass("h-[var(--toolbar-control-h)]", "rounded-[var(--radius-pill)]");
    for (const name of ["Document", "Presentation"]) {
      expect(screen.getByRole("button", { name })).toHaveClass(
        "h-full",
        "max-md:min-h-[var(--touch-target-min)]",
      );
    }
  });

  // R08: two visually identical segmented pills in the slides toolbar read as
  // peers; a muted "Format" caption nests the density group semantically.
  it("names the group with a visible Format caption", () => {
    render(<SlideDensityControl value="document" onChange={vi.fn()} />);

    expect(screen.getByText("Format")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Slide density" })).toBeInTheDocument();
  });

  it("renders Russian format labels when the active locale is ru", () => {
    render(
      <I18nProvider initialLocale="ru">
        <SlideDensityControl value="document" onChange={vi.fn()} />
      </I18nProvider>,
    );

    expect(screen.getByText("Формат")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Плотность слайдов" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Документ" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Презентация" })).toBeInTheDocument();
  });
});
