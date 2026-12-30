// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  archivedRow,
  makeRow,
  openRow,
  publishedFresh,
  publishedStale,
  renderTab,
} from "../periods-tab/periods-tab.test-harness";

const navigation = vi.hoisted(() => ({
  search: "",
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useRouter: () => ({ replace: navigation.replace }),
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

function lastQuery(): URLSearchParams {
  const call = navigation.replace.mock.calls.at(-1);
  expect(call).toBeDefined();
  const url = String(call?.[0]);
  expect(url.startsWith("/admin?")).toBe(true);
  return new URLSearchParams(url.slice("/admin?".length));
}

describe("PeriodsTab — list state", () => {
  beforeEach(() => {
    navigation.search = "";
    navigation.replace.mockReset();
  });

  it("lists the open period before other active periods", async () => {
    renderTab({ active: [publishedFresh, publishedStale, openRow] });

    await waitFor(() => {
      expect(screen.getByTestId(`periods-active-row-${openRow.id}`)).toBeInTheDocument();
    });
    const rows = screen
      .getByTestId("periods-active-table")
      .querySelectorAll<HTMLTableRowElement>("tbody tr");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveAttribute("data-testid", `periods-active-row-${openRow.id}`);
  });

  it("orders non-open weeks by actual start across year boundaries", async () => {
    const dates = ["2026-12-21", "2027-01-04", "2026-12-28", "2026-12-14"];
    const periods = dates.map((date, index) =>
      makeRow({
        ...publishedFresh,
        id: `11111111-1111-4111-8111-11111111115${index}`,
        periodStart: new Date(date),
        periodEnd: new Date(new Date(date).getTime() + 6 * 86_400_000),
      }),
    );
    renderTab({ active: periods });
    await screen.findByTestId("periods-active-row-11111111-1111-4111-8111-111111111150");
    const rows = screen
      .getByTestId("periods-active-table")
      .querySelectorAll<HTMLTableRowElement>("tbody tr");
    expect(Array.from(rows, (row) => row.dataset.testid)).toEqual(
      [1, 2, 0, 3].map((index) => `periods-active-row-11111111-1111-4111-8111-11111111115${index}`),
    );
  });

  it("orders loaded archive weeks newest first across years", async () => {
    const older = makeRow({ ...archivedRow, id: "older", periodStart: new Date("2026-12-28") });
    const newer = makeRow({ ...archivedRow, id: "newer", periodStart: new Date("2027-01-04") });
    navigation.search = "tab=periods&periodsArchive=archived";
    renderTab({ archive: [older, newer] });
    await screen.findByTestId("periods-archive-row-newer");
    const rows = screen
      .getByTestId("periods-archive-table")
      .querySelectorAll<HTMLTableRowElement>("tbody tr");
    expect(Array.from(rows, (row) => row.dataset.testid)).toEqual([
      "periods-archive-row-newer",
      "periods-archive-row-older",
    ]);
  });

  it("shows the loaded archive count and drops the repeated legends", async () => {
    renderTab();

    expect(await screen.findByText("1 archived")).toBeInTheDocument();
    expect(screen.queryByText("scheduled · open · published")).not.toBeInTheDocument();
    expect(screen.queryByText("archived")).not.toBeInTheDocument();
    expect(archivedRow.archived).toBe(true);
  });

  it("opens only the older week selected in the admin menu", async () => {
    navigation.search = new URLSearchParams({
      tab: "periods",
      periodsSearch: "Week 52, Dec 21–27, 2026",
    }).toString();
    const older = makeRow({
      ...openRow,
      periodStart: new Date("2026-12-21"),
      periodEnd: new Date("2026-12-27"),
    });
    const newer = makeRow({
      ...openRow,
      id: publishedFresh.id,
      periodStart: new Date("2026-12-28"),
      periodEnd: new Date("2027-01-03"),
    });
    renderTab({ active: [newer, older] });
    expect(await screen.findByTestId(`periods-active-row-${older.id}`)).toBeInTheDocument();
    expect(screen.queryByTestId(`periods-active-row-${newer.id}`)).toBeNull();
  });

  it("restores and writes the search query in the page address", async () => {
    navigation.search = "tab=periods&periodsSearch=Q1";
    renderTab({
      active: [
        makeRow({ id: "11111111-1111-4111-8111-111111111155", weekLabel: "Q1 kickoff" }),
        makeRow({ id: "11111111-1111-4111-8111-111111111156", weekLabel: "Q2 wrap" }),
      ],
    });

    expect(await screen.findByText("Q1 kickoff")).toBeInTheDocument();
    expect(screen.queryByText("Q2 wrap")).not.toBeInTheDocument();
    expect(screen.getByTestId("periods-search")).toHaveValue("Q1");

    fireEvent.change(screen.getByTestId("periods-search"), { target: { value: "Q2" } });

    expect(lastQuery().get("periodsSearch")).toBe("Q2");
    expect(screen.getByText("Q2 wrap")).toBeInTheDocument();
    expect(screen.queryByText("Q1 kickoff")).not.toBeInTheDocument();
  });

  it("ignores repeated search values from the address", async () => {
    navigation.search = "tab=periods&periodsSearch=Q1&periodsSearch=Q2";
    renderTab({
      active: [
        makeRow({ id: "11111111-1111-4111-8111-111111111155", weekLabel: "Q1 kickoff" }),
        makeRow({ id: "11111111-1111-4111-8111-111111111156", weekLabel: "Q2 wrap" }),
      ],
    });

    expect(await screen.findByText("Q1 kickoff")).toBeInTheDocument();
    expect(screen.getByText("Q2 wrap")).toBeInTheDocument();
    expect(screen.getByTestId("periods-search")).toHaveValue("");
  });
});
