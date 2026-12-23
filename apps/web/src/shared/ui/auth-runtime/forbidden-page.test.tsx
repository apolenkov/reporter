import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { I18nProvider } from "../../../i18n/provider";
import { ForbiddenPage } from "./forbidden-page";

describe("ForbiddenPage", () => {
  it("renders the page-unavailable heading with a plain required-role reason", () => {
    render(<ForbiddenPage requiredRoles={["head"]} homeHref="/head/dashboard" />);
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: /page unavailable for your role/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/available to the head role only/i)).toBeInTheDocument();
    expect(screen.getByText(/you do not have access to this page/i)).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/head back|dashboard/i);
  });

  it("names the lead role Reporter", () => {
    render(<ForbiddenPage requiredRoles={["lead"]} homeHref="/" />);
    expect(screen.getByText(/available to the Reporter role only/)).toBeInTheDocument();
  });

  it("joins multiple required roles with ' or '", () => {
    render(<ForbiddenPage requiredRoles={["head", "admin"]} homeHref="/head/dashboard" />);
    expect(screen.getByText(/Head or Admin/)).toBeInTheDocument();
  });

  it("does not render a broken role sentence when no role is allowed (feature-disabled feedback inbox)", () => {
    // webEnv.productFeedbackInboxRoles() returns [] when feedback is disabled
    // and feedback/layout.tsx passes it to RoleGate -> ForbiddenPage.
    render(<ForbiddenPage requiredRoles={[]} homeHref="/head/dashboard" />);
    expect(document.body.textContent).not.toMatch(/\bthe\s+role\b/);
  });

  it.each(["/reporter/report", "/reports/latest", "/head/dashboard", "/admin", "/"])(
    "links to the caller-resolved home %s",
    (homeHref) => {
      render(<ForbiddenPage requiredRoles={["head"]} homeHref={homeHref} />);
      const link = screen.getByRole("link", { name: "Go to my home page" });
      expect(link).toHaveAttribute("href", homeHref);
      expect(document.body).not.toHaveTextContent(/\blead\b|\bviewer\b/i);
    },
  );

  it("uses a single native <main> landmark without an explicit role attribute", () => {
    render(<ForbiddenPage requiredRoles={["head"]} homeHref="/head/dashboard" />);
    const allMains = screen.getAllByRole("main");
    expect(allMains).toHaveLength(1);
    expect(allMains[0]).not.toHaveAttribute("role");
    expect(allMains[0]).toHaveAttribute("id", "main-content");
    expect(allMains[0]).toHaveAttribute("tabindex", "-1");
  });

  it("renders Russian access-denied copy and role names when locale is ru", () => {
    render(
      <I18nProvider initialLocale="ru">
        <ForbiddenPage requiredRoles={["head", "admin"]} homeHref="/reporter/report" />
      </I18nProvider>,
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "Страница недоступна для\u00A0вашей роли" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Руководитель или Администратор/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Перейти на главную" })).toHaveAttribute(
      "href",
      "/reporter/report",
    );
  });
});
