import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { I18nProvider } from "../../i18n/provider";
import NotFound from "../not-found";

describe("NotFound", () => {
  it("renders an app-styled 404 with a link home", () => {
    render(<NotFound />);
    expect(screen.getByRole("heading", { name: "Page not found" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to home" })).toHaveAttribute("href", "/");
  });

  it("renders Russian 404 copy when the active locale is ru", () => {
    render(
      <I18nProvider initialLocale="ru">
        <NotFound />
      </I18nProvider>,
    );
    expect(screen.getByRole("heading", { name: "Страница не найдена" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "На главную" })).toHaveAttribute("href", "/");
  });
});
