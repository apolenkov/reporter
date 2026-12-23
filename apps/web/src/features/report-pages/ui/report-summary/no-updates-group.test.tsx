// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { makeReport } from "../product/product-accordion.fixtures";
import { ProductNoUpdatesGroup } from "./no-updates-group";

describe("ProductNoUpdatesGroup", () => {
  it("folds no-update products into one expandable line", () => {
    const { container } = render(
      <ProductNoUpdatesGroup
        products={[
          makeReport({ id: "p1", name: "Payments" }),
          makeReport({ id: "p2", name: "Billing" }),
          makeReport({ id: "p3", name: "Mobile" }),
        ]}
      />,
    );

    const toggle = screen.getByRole("button", { name: "No updates: 3" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryByText("Payments")).not.toBeInTheDocument();
    expect(container.firstElementChild).toHaveAttribute("data-print-empty", "true");

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Payments")).toBeVisible();
    expect(screen.getByText("Billing")).toBeVisible();
    expect(screen.getByText("Mobile")).toBeVisible();
  });

  it("renders nothing for an empty list", () => {
    const { container } = render(<ProductNoUpdatesGroup products={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
