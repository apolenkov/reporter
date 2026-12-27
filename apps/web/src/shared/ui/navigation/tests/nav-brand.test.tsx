import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { NavBrand } from "../nav-brand";

describe("NavBrand", () => {
  it("leaves identity to the menu and links directly to the role home", () => {
    render(<NavBrand role="head" />);
    expect(screen.getByRole("link", { name: "Weekly Report — home page" })).toHaveAttribute(
      "href",
      "/head/dashboard",
    );
    expect(screen.queryByTestId("nav-identity")).toBeNull();
  });
});
