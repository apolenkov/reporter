import { fireEvent, render, screen } from "@testing-library/react";
import { useLayoutEffect } from "react";
import { afterEach, expect, it, vi } from "vitest";

import { ReaderReport } from "../weekly/weekly-report-actions/reader-memory";
import { useReaderScroll } from "../weekly/weekly-report-actions/use-reader-scroll";
import { ProductRowFixture, reportWithContent } from "./product-accordion.fixtures";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/head/report",
}));

afterEach(() => {
  vi.unstubAllGlobals();
  window.sessionStorage.clear();
});

function Content({ week }: { readonly week: string }) {
  useReaderScroll(week);
  return null;
}

function CachedWeek({ week }: { readonly week: string }) {
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [week]);
  return <Content week={week} />;
}

it("restores a cached week after the parent resets scroll", () => {
  const position = 480;
  vi.stubGlobal("scrollTo", (_x: number, y: number) => {
    vi.stubGlobal("scrollY", y);
  });
  const { rerender } = render(<CachedWeek week="a" />);
  window.scrollTo(0, position);
  fireEvent.scroll(window);
  rerender(<CachedWeek week="b" />);
  fireEvent.scroll(window);
  expect(window.scrollY).toBe(0);
  rerender(<CachedWeek week="a" />);
  fireEvent.scroll(window);
  expect(window.sessionStorage.getItem("a:scroll")).toBe(String(position));
  expect(window.scrollY).toBe(position);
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
