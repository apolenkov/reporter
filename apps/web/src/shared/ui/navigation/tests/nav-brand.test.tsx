import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import { NavBrand } from "../nav-brand";

function brand() {
  const props = {
    role: "head" as const,
    userName: "Montgomery Alexandria Catherine",
    department: "Demo · Software Development",
    sessionLoading: false,
  };
  return (
    <I18nProvider initialLocale="en">
      <NavBrand {...props} />
    </I18nProvider>
  );
}

describe("NavBrand identity", () => {
  it("shows the short name and role, keeps the department readable, and opens the full identity when clipped", async () => {
    const { rerender } = render(brand());
    const identity = screen.getByTestId("nav-identity");
    expect(identity).toHaveTextContent("Montgomery A.C. · Head · Demo · Software Development");
    expect(identity).not.toHaveAttribute("title");
    expect(identity).not.toHaveAttribute("aria-describedby");
    expect(identity).not.toHaveAttribute("tabindex");
    expect(within(identity).getByText(/Software Development/)).toHaveClass(
      "sr-only",
      "xl:not-sr-only",
    );
    Object.defineProperty(identity, "scrollWidth", { configurable: true, value: 400 });
    Object.defineProperty(identity, "clientWidth", { configurable: true, value: 120 });
    rerender(brand());
    expect(identity).toHaveAttribute("tabindex", "0");
    identity.focus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Montgomery Alexandria Catherine · Head · Demo · Software Development",
    );
  });
});
