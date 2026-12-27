// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  type ActionLogInput,
  type ActionLogPage,
  ACTORS,
  event,
  filterEvents,
} from "./tests/action-log-tab.fixtures";
import { renderTab } from "./tests/render-action-log-tab";

const nav = vi.hoisted(() => ({
  currentSearch: "",
  replace: vi.fn<(url: string, options?: { scroll?: boolean }) => void>(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: nav.replace }),
  usePathname: () => "/admin",
  useSearchParams: () => new URLSearchParams(nav.currentSearch),
}));

beforeEach(() => {
  nav.currentSearch = "";
  nav.replace.mockImplementation((url: string) => {
    const index = url.indexOf("?");
    nav.currentSearch = index === -1 ? "" : url.slice(index + 1);
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("ActionLogTab pagination", () => {
  it.each(["admin.deactivateUser", "admin.activateUser", "admin.deleteUser"])(
    "identifies the target of %s",
    async (procedure) => {
      const items = [event("change", "actor", { procedure })];
      renderTab(
        () => Promise.resolve({ items, nextCursor: null }),
        [{ id: "change-target", name: "Target" }],
      );
      expect(await screen.findByText("Affected user: Target")).toBeVisible();
    },
  );

  it("withholds target labels until the directory and periods arrive", async () => {
    const items = [
      event("change", "actor"),
      event("publish", "actor", { procedure: "period.publish" }),
    ];
    renderTab(() => Promise.resolve({ items, nextCursor: null }), null);
    await screen.findByText("Saved user");
    expect(screen.queryByText(/Affected user:|Report unavailable/)).toBeNull();
  });

  it("shows the target week, its date range or a missing report", async () => {
    const items = ["period.publish", "period.reopen", "admin.deleteReport"].map((procedure, i) =>
      event(String(i), "actor", { procedure }),
    );
    const dates = { periodStart: new Date("2026-06-01"), periodEnd: new Date("2026-06-07") };
    renderTab(() => Promise.resolve({ items, nextCursor: null }), ACTORS, [
      { ...dates, id: "1-target", weekLabel: "  " },
      { ...dates, id: "0-target", weekLabel: "Summer week" },
    ]);
    expect(await screen.findByText("Summer week, Jun 1–7, 2026")).toBeVisible();
    expect(screen.getByText(/^Jun 1–7, 2026$/u)).toBeVisible();
    expect(screen.getByText("Report unavailable")).toBeVisible();
  });

  it("names an affected user only from the already loaded directory", async () => {
    const users = [
      { id: "actor-id", name: "Example actor" },
      { id: "target-id", name: "Example target" },
    ];
    const rows = [
      { ...event("known", "actor-id"), targetId: "target-id" },
      { ...event("unknown", "actor-id"), targetId: "missing-id" },
      { ...event("other", "actor-id", { procedure: "period.publish" }), targetId: "target-id" },
    ];
    renderTab(() => Promise.resolve({ items: rows, nextCursor: null }), users);
    expect(await screen.findByText("Affected user: Example target")).toBeInTheDocument();
    expect(screen.getByText("Affected user: name unavailable")).toBeInTheDocument();
    expect(screen.queryByText("target-id")).not.toBeInTheDocument();
    expect(screen.queryByText("missing-id")).not.toBeInTheDocument();
  });

  it("uses already-loaded actor names and finds a record by the person's name", async () => {
    const users = [{ id: "known-id", name: "Alice Ivanova" }] as const;
    const rows = [event("first", "known-id"), event("second", "unknown-id")];
    const list = vi.fn((input: ActionLogInput) =>
      Promise.resolve(filterEvents(rows, input, users)),
    );
    renderTab(list, users);
    const user = userEvent.setup();

    expect(await screen.findByText("2 loaded")).toBeInTheDocument();
    expect(screen.getByText("Alice Ivanova")).toBeInTheDocument();
    expect(screen.getByText("Deleted user")).toBeInTheDocument();
    expect(screen.queryByText("unknown-id")).not.toBeInTheDocument();
    const tableRegion = screen.getByRole("region", { name: "Action log table" });
    expect(tableRegion).not.toHaveAccessibleDescription();
    expect(tableRegion.querySelector("table")).toHaveClass("w-full");

    await user.type(screen.getByRole("searchbox", { name: "Search actions" }), "alice");
    expect(await screen.findByText("1 loaded")).toBeInTheDocument();
    expect(screen.getByText("Alice Ivanova")).toBeInTheDocument();
    expect(screen.queryByText("unknown-id")).toBeNull();
    expect(list).toHaveBeenLastCalledWith({
      limit: 20,
      query: "alice",
      direction: "forward",
    });
    await user.click(screen.getByRole("button", { name: "Details: show" }));
    expect(screen.getByRole("region", { name: "Action details for first" })).toHaveTextContent(
      "known-id",
    );
  });

  it("sends operation codes whose visible labels match the search text", async () => {
    const rows = [
      event("saved", "first-user", { procedure: "admin.saveUser" }),
      event("deleted", "second-user", { procedure: "admin.deleteUser" }),
    ];
    const list = vi.fn((input: ActionLogInput) => Promise.resolve(filterEvents(rows, input)));
    renderTab(list);
    const user = userEvent.setup();

    expect(await screen.findByText("2 loaded")).toBeInTheDocument();
    await user.type(screen.getByRole("searchbox", { name: "Search actions" }), "Saved user");

    await waitFor(
      () => {
        expect(list).toHaveBeenLastCalledWith({
          limit: 20,
          query: "Saved user",
          procedureCodes: ["admin.saveUser"],
          direction: "forward",
        });
      },
      { timeout: 1500 },
    );
    expect(await screen.findByText("1 loaded")).toBeInTheDocument();
    expect(screen.getByText("first-user")).toBeInTheDocument();
    expect(screen.queryByText("second-user")).toBeNull();
  });

  it("waits 300 ms after the last keystroke before querying", async () => {
    const rows = [event("first", "first-user")];
    const list = vi.fn((input: ActionLogInput) => Promise.resolve(filterEvents(rows, input)));
    renderTab(list);
    const user = userEvent.setup();

    expect(await screen.findByText("1 loaded")).toBeInTheDocument();
    const search = screen.getByRole("searchbox", { name: "Search actions" });
    await user.type(search, "alice");
    expect(list).toHaveBeenCalledTimes(1);
    await waitFor(
      () => {
        expect(list).toHaveBeenCalledTimes(2);
      },
      { timeout: 1500 },
    );
    expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ query: "alice" }));
  });

  it("keeps previous rows and open details while the next search loads", async () => {
    const row = event("first", "first-user");
    const pending = Promise.withResolvers<ActionLogPage>();
    const list = vi.fn((input: ActionLogInput): Promise<ActionLogPage> => {
      if (input.query === undefined) return Promise.resolve({ items: [row], nextCursor: null });
      return pending.promise;
    });
    renderTab(list);
    const user = userEvent.setup();

    expect(await screen.findByText("first-user")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Details: show" }));
    expect(screen.getByRole("region", { name: "Action details for first" })).toBeInTheDocument();
    const search = screen.getByRole("searchbox", { name: "Search actions" });
    expect(search).toHaveProperty("maxLength", 100);

    await user.type(search, "first");
    await waitFor(
      () => {
        expect(list).toHaveBeenCalledTimes(2);
      },
      { timeout: 1500 },
    );
    expect(screen.getAllByText("first-user").length).toBeGreaterThan(0);
    expect(screen.getByRole("region", { name: "Action details for first" })).toBeInTheDocument();

    pending.resolve({ items: [row, event("second", "second-user")], nextCursor: null });
    expect(await screen.findByText("second-user")).toBeInTheDocument();
    expect(screen.getAllByText("first-user").length).toBeGreaterThan(0);
    expect(screen.getByRole("region", { name: "Action details for first" })).toBeInTheDocument();
  });

  it("resets filters when the address changes without parameters", async () => {
    const rows = [event("first", "first-user")];
    const list = vi.fn((input: ActionLogInput) => Promise.resolve(filterEvents(rows, input)));
    const view = renderTab(list);
    const user = userEvent.setup();

    expect(await screen.findByText("1 loaded")).toBeInTheDocument();
    const search = screen.getByRole("searchbox", { name: "Search actions" });
    await user.type(search, "stale");
    await waitFor(
      () => {
        expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ query: "stale" }));
      },
      { timeout: 1500 },
    );
    await user.click(screen.getByRole("switch", { name: "Errors only" }));
    await waitFor(() => {
      expect(nav.replace).toHaveBeenLastCalledWith(expect.stringContaining("actionFailed=1"), {
        scroll: false,
      });
    });

    nav.currentSearch = "";
    view.rerenderTab();

    await waitFor(() => {
      expect(search).toHaveValue("");
    });
    expect(screen.getByRole("switch", { name: "Errors only" })).not.toBeChecked();
    await waitFor(() => {
      expect(list).toHaveBeenLastCalledWith({ limit: 20, direction: "forward" });
    });
  });

  it("resets the cursor when the search changes and keeps the next page available", async () => {
    const firstPage = Array.from({ length: 20 }, (_, index) =>
      event(
        `event-${index + 1}`,
        index < 2 ? `matching-user-${index + 1}` : `other-user-${index + 1}`,
      ),
    );
    const nextPage = event("event-21", "next-page-user");
    const list = vi.fn((input: ActionLogInput): Promise<ActionLogPage> => {
      if (input.cursor === "cursor-2") {
        return Promise.resolve({ items: [nextPage], nextCursor: null });
      }
      if (input.query === undefined && input.failedOnly !== true) {
        return Promise.resolve({ items: firstPage, nextCursor: "cursor-2" });
      }
      return Promise.resolve(filterEvents(firstPage, input));
    });
    renderTab(list);
    const user = userEvent.setup();

    expect(await screen.findByText("20 loaded · more available")).toBeInTheDocument();
    const search = screen.getByRole("searchbox", { name: "Search actions" });

    await user.type(search, "matching-user");
    await waitFor(
      () => {
        expect(list).toHaveBeenLastCalledWith({
          limit: 20,
          query: "matching-user",
          direction: "forward",
        });
      },
      { timeout: 1500 },
    );
    expect(await screen.findByText("2 loaded")).toBeInTheDocument();
    expect(screen.getByText("matching-user-1")).toBeInTheDocument();

    await user.clear(search);
    await user.type(search, "no-such-action");
    expect(await screen.findByText("Nothing found", {}, { timeout: 1500 })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reset filters" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(await screen.findByText("20 loaded · more available")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByText("21 loaded")).toBeInTheDocument();
    expect(screen.getByText("next-page-user")).toBeInTheDocument();
  });

  it("requests the real cursor with limit 20 and appends the page", async () => {
    const first = event("first", "first-user");
    const second = event("second", "second-user");
    const list = vi.fn((input: ActionLogInput): Promise<ActionLogPage> =>
      Promise.resolve(
        input.cursor === "cursor-2"
          ? { items: [second], nextCursor: null }
          : { items: [first], nextCursor: "cursor-2" },
      ),
    );
    renderTab(list);

    expect(await screen.findByText("first-user")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Load more" }));

    expect(await screen.findByText("second-user")).toBeInTheDocument();
    expect(screen.getByText("first-user")).toBeInTheDocument();
    expect(list).toHaveBeenNthCalledWith(1, {
      limit: 20,
      direction: "forward",
    });
    expect(list).toHaveBeenNthCalledWith(2, {
      limit: 20,
      cursor: "cursor-2",
      direction: "forward",
    });
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
  });

  it("retains loaded rows after a next-page failure and retries from Load more", async () => {
    const first = event("first", "first-user");
    const second = event("second", "second-user");
    let nextPageAttempts = 0;
    const list = vi.fn((input: ActionLogInput): Promise<ActionLogPage> => {
      if (input.cursor !== "cursor-2") {
        return Promise.resolve({ items: [first], nextCursor: "cursor-2" });
      }
      nextPageAttempts += 1;
      if (nextPageAttempts === 1) {
        return Promise.reject(new Error("page unavailable"));
      }
      return Promise.resolve({ items: [second], nextCursor: null });
    });
    renderTab(list);
    const user = userEvent.setup();

    expect(await screen.findByText("first-user")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Load more" }));
    await waitFor(() => {
      expect(list).toHaveBeenCalledTimes(2);
    });

    expect(screen.getByText("first-user")).toBeInTheDocument();
    const retry = screen.getByRole("button", { name: "Load more" });
    expect(retry).toBeEnabled();

    await user.click(retry);
    expect(await screen.findByText("second-user")).toBeInTheDocument();
    expect(screen.getByText("first-user")).toBeInTheDocument();
    expect(list).toHaveBeenCalledTimes(3);
    expect(list.mock.calls[2]?.[0]).toEqual({
      limit: 20,
      cursor: "cursor-2",
      direction: "forward",
    });
  });
});

describe("ActionLogTab filters", () => {
  it("keeps the search and failure toggle in the page address and queries the server", async () => {
    const rows = [event("ok", "first-user"), event("failed", "second-user", { failed: true })];
    const list = vi.fn((input: ActionLogInput) => Promise.resolve(filterEvents(rows, input)));
    renderTab(list);
    const user = userEvent.setup();

    expect(await screen.findByText("2 loaded")).toBeInTheDocument();
    await user.type(screen.getByRole("searchbox", { name: "Search actions" }), "second");
    await waitFor(
      () => {
        expect(nav.replace).toHaveBeenLastCalledWith("/admin?actionQuery=second", {
          scroll: false,
        });
      },
      { timeout: 1500 },
    );
    await waitFor(() => {
      expect(list).toHaveBeenLastCalledWith({
        limit: 20,
        query: "second",
        direction: "forward",
      });
    });

    await user.click(screen.getByRole("switch", { name: "Errors only" }));
    expect(nav.replace).toHaveBeenLastCalledWith("/admin?actionQuery=second&actionFailed=1", {
      scroll: false,
    });
    await waitFor(() => {
      expect(list).toHaveBeenLastCalledWith({
        limit: 20,
        query: "second",
        failedOnly: true,
        direction: "forward",
      });
    });
    expect(await screen.findByText("1 loaded")).toBeInTheDocument();
    expect(screen.getByText("Invalid data")).toBeInTheDocument();
    expect(screen.queryByText("BAD_REQUEST")).toBeNull();
  });

  it("opens from a shared filtered address and resets filters from the no-match state", async () => {
    nav.currentSearch = "actionQuery=missing&actionFailed=1";
    const list = vi.fn((input: ActionLogInput) => Promise.resolve(filterEvents([], input)));
    renderTab(list);
    const user = userEvent.setup();

    expect(await screen.findByText("Nothing found")).toBeInTheDocument();
    expect(list).toHaveBeenCalledWith({
      limit: 20,
      query: "missing",
      failedOnly: true,
      direction: "forward",
    });
    expect(screen.getByRole("switch", { name: "Errors only" })).toBeChecked();

    await user.click(screen.getByRole("button", { name: "Reset filters" }));
    expect(nav.replace).toHaveBeenLastCalledWith("/admin", { scroll: false });
    expect(await screen.findByText("No actions recorded yet.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reset filters" })).toBeNull();
  });

  it("shows the empty log without a reset action when no filters are set", async () => {
    renderTab(() => Promise.resolve({ items: [], nextCursor: null }));

    expect(await screen.findByText("No actions recorded yet.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Reset filters" })).toBeNull();
  });
});

describe("ActionLogTab narrow layout", () => {
  it("renders cards below 40rem and expands details from the whole card", async () => {
    const matchMedia = vi.fn().mockReturnValue({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    vi.stubGlobal("matchMedia", matchMedia);
    renderTab(() => Promise.resolve({ items: [event("first", "first-user")], nextCursor: null }));
    const user = userEvent.setup();

    const list = await screen.findByRole("list", { name: "Action log cards" });
    expect(matchMedia).toHaveBeenCalledWith("(width < 40rem)");
    expect(screen.queryByRole("table")).toBeNull();
    expect(within(list).getByText("Performed by: first-user")).toBeInTheDocument();
    expect(within(list).getByText("Saved user")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Details/ }));
    expect(screen.getByRole("region", { name: "Action details for first" })).toHaveTextContent(
      "first-target",
    );
  });

  it("renders a shared table with five headers and five cells in every row", async () => {
    renderTab(() =>
      Promise.resolve({
        items: [event("first", "first-user"), event("second", "second-user")],
        nextCursor: null,
      }),
    );

    const tableRegion = await screen.findByRole("region", { name: "Action log table" });
    expect(within(tableRegion).getByRole("columnheader", { name: "Performed by" })).toBeVisible();
    expect(tableRegion).toHaveClass("overflow-x-auto");
    expect(within(tableRegion).getAllByRole("columnheader")).toHaveLength(5);
    const rows = tableRegion.querySelectorAll("tbody tr");
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      const cells = row.querySelectorAll("td");
      expect(cells).toHaveLength(5);
      for (const cell of cells) expect(cell).not.toHaveClass("hidden");
    }
  });

  it("pins the last column beside its heading", async () => {
    renderTab(() =>
      Promise.resolve({
        items: [event("first", "first-user"), event("second", "second-user")],
        nextCursor: null,
      }),
    );

    const tableRegion = await screen.findByRole("region", { name: "Action log table" });
    const headers = within(tableRegion).getAllByRole("columnheader");
    expect(headers.at(-1)).toHaveClass(
      "sm:sticky",
      "sm:right-0",
      "sm:z-20",
      "sm:shadow-pinned-column",
      "sm:bg-background",
    );
    const rows = tableRegion.querySelectorAll("tbody tr");
    for (const row of rows) {
      const cells = Array.from(row.querySelectorAll("td"));
      expect(cells.at(-1)).toHaveClass(
        "sm:sticky",
        "sm:right-0",
        "sm:z-0",
        "sm:shadow-pinned-column",
        "sm:bg-card",
        "sm:group-hover/row:bg-[var(--color-surface-hover)]",
      );
    }
  });
});
