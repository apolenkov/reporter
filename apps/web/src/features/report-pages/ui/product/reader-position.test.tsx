import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

import { ReaderReport } from "../weekly/weekly-report-actions/reader-memory";
import { ProductRowFixture, reportWithContent } from "./product-accordion.fixtures";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/head/report",
}));

afterEach(() => {
  window.sessionStorage.clear();
});

it("keeps a manual collapse when the highlight fades", () => {
  const row = (highlighted: boolean) => (
    <ReaderReport.Provider value="week">
      <ProductRowFixture
        report={reportWithContent}
        navigationEpoch={1}
        highlighted={highlighted}
        instanceRootId="product"
      />
    </ReaderReport.Provider>
  );
  const { rerender } = render(row(true));
  fireEvent.click(screen.getByRole("button", { name: /Product Alpha/u }));
  expect(window.sessionStorage.getItem("week:product:product")).toBe("0");
  rerender(row(false));
  expect(window.sessionStorage.getItem("week:product:product")).toBe("0");
});
