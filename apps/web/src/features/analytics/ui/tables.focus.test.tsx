import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { AnalyticsTable, StickyColumnHeader } from "./analytics-table";

it("scrolls both ways to expose focused links outside the sticky name column", async () => {
  const user = userEvent.setup();
  render(
    <>
      <h2 id="focus-table">Weeks</h2>
      <AnalyticsTable
        headingId="focus-table"
        caption="Weeks data"
        columns={["data", "data"]}
        showScrollHint
      >
        <thead>
          <tr>
            <StickyColumnHeader>Product</StickyColumnHeader>
            <th scope="col">
              <a href="#first">First</a>
            </th>
            <th scope="col">
              <a href="#second">Second</a>
            </th>
          </tr>
        </thead>
      </AnalyticsTable>
    </>,
  );
  const region = screen.getByRole("region", { name: "Weeks" });
  const sticky = screen.getByRole("columnheader", { name: "Product" });
  const first = screen.getByRole("link", { name: "First" });
  const second = screen.getByRole("link", { name: "Second" });
  const scrollBy = vi.fn();
  Object.defineProperty(region, "scrollBy", { configurable: true, value: scrollBy });
  Object.defineProperty(region, "clientWidth", { configurable: true, value: 300 });
  vi.spyOn(region, "getBoundingClientRect").mockReturnValue(new DOMRect(20, 0, 300, 100));
  vi.spyOn(sticky, "getBoundingClientRect").mockReturnValue(new DOMRect(20, 0, 120, 40));
  const firstBounds = vi
    .spyOn(first, "getBoundingClientRect")
    .mockReturnValue(new DOMRect(150, 0, 100, 40));
  vi.spyOn(second, "getBoundingClientRect").mockReturnValue(new DOMRect(280, 0, 100, 40));
  await user.tab();
  expect(region).toHaveFocus();
  await user.tab();
  expect(first).toHaveFocus();
  expect(scrollBy).not.toHaveBeenCalled();
  await user.tab();
  expect(second).toHaveFocus();
  expect(scrollBy).toHaveBeenLastCalledWith({ left: 60, behavior: "instant" });
  firstBounds.mockReturnValue(new DOMRect(90, 0, 100, 40));
  await user.tab({ shift: true });
  expect(first).toHaveFocus();
  expect(scrollBy).toHaveBeenLastCalledWith({ left: -50, behavior: "instant" });
});
