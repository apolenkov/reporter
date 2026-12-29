// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { PeriodWeekList } from "./period-week-list";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  usePathname: () => "/reporter/report/week-21",
  useSearchParams: () => new URLSearchParams(),
}));

const periods = [21, 14].map((day) => ({
  id: `week-${String(day)}`,
  periodStart: new Date(`2026-12-${String(day)}T00:00:00.000Z`),
  weekLabel: `Week of ${String(day)}`,
  dateRange: `Dec ${String(day)}`,
  isCurrent: day === 21,
}));

it("marks the open week and opens another one with a single press", async () => {
  const user = userEvent.setup();
  const onChosen = vi.fn();
  render(<PeriodWeekList periods={periods} leadSubmittedAt={null} onChosen={onChosen} />);
  expect(screen.getAllByRole("listitem")).toHaveLength(2);
  const open = screen.getByRole("button", { current: "page" });
  expect(open).toHaveTextContent("Dec 21");

  await user.click(open);
  expect(onChosen).toHaveBeenCalledOnce();
  expect(push).not.toHaveBeenCalled();

  await user.click(screen.getByRole("button", { name: "Dec 14" }));
  expect(onChosen).toHaveBeenCalledTimes(2);
  expect(push).toHaveBeenCalledExactlyOnceWith("/reporter/report/week-14");
});
