import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import { makeRow } from "../periods-tab/periods-tab.test-harness";
import { PeriodTable } from "./periods-tab-table";

function handlers() {
  return {
    onEdit: vi.fn(),
    onPublish: vi.fn(),
    onReopen: vi.fn(),
    onArchive: vi.fn(),
    onUnarchive: vi.fn(),
    onDelete: vi.fn(),
  };
}

function renderTable(
  rows: readonly ReturnType<typeof makeRow>[],
  overrides: Partial<Parameters<typeof PeriodTable>[0]> = {},
) {
  const actions = handlers();
  render(
    <PeriodTable
      rows={rows}
      testIdPrefix="active"
      timeZone="Europe/Moscow"
      now={new Date("2026-05-08T12:00:00Z")}
      {...actions}
      {...overrides}
    />,
  );
  return actions;
}

describe("PeriodTable responsive rows", () => {
  it("stacks the week and dates while retaining progress and lifecycle actions", async () => {
    const row = makeRow({
      weekLabel: "Week 19",
      periodStatus: "reopened",
      canArchive: true,
    });
    const actions = renderTable([row]);
    const user = userEvent.setup();
    const record = screen.getByTestId(`periods-active-row-${row.id}`);
    expect(record).toHaveClass(
      "grid",
      "sm:table-row",
      "grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))]",
    );
    expect(within(record).getByText("Week 19")).toHaveClass("block");
    expect(record).toHaveTextContent("May 4–10, 2026");
    expect(within(record).getByText("State")).toHaveClass("sm:hidden");
    expect(within(record).getByText("Progress")).toHaveClass("sm:hidden");
    expect(within(record).getByText("Deadline")).toHaveClass("sm:hidden");
    expect(record).toHaveTextContent(/Sat, May 9, 9:00\sPM MSK/u);
    expect(screen.getByTestId(`periods-row-${row.id}-progress`)).toHaveTextContent("3/6");
    expect(screen.getByTestId(`periods-row-${row.id}-reopened-badge`)).toHaveClass("text-xs");
    await user.click(screen.getByTestId(`action-edit-${row.id}`));
    await user.click(screen.getByTestId(`action-publish-${row.id}`));
    expect(actions.onEdit).toHaveBeenCalledWith(row);
    expect(actions.onPublish).toHaveBeenCalledWith(row);
  });

  it("localizes the default week label in Russian and keeps a custom period name", () => {
    const actions = handlers();
    const renderRu = (weekLabel: string) => (
      <I18nProvider initialLocale="ru">
        <PeriodTable
          rows={[makeRow({ weekLabel })]}
          testIdPrefix="active"
          timeZone="Europe/Moscow"
          now={new Date("2026-05-08T12:00:00Z")}
          {...actions}
        />
      </I18nProvider>
    );
    const { rerender } = render(renderRu("Week 19"));
    expect(screen.getByText("Неделя 19")).toBeInTheDocument();
    expect(screen.queryByText("Week 19")).toBeNull();

    rerender(renderRu("Sprint 19"));
    expect(screen.getByText("Sprint 19")).toBeInTheDocument();
    expect(screen.queryByText("Неделя 19")).toBeNull();
  });

  it("pins the actions column and keeps the deadline on one line from lg", () => {
    const row = makeRow({});
    renderTable([row]);

    const actionHeader = screen.getAllByRole("columnheader").at(-1);
    expect(actionHeader).toHaveClass(
      "sm:sticky",
      "sm:right-0",
      "sm:z-20",
      "sm:shadow-pinned-column",
      "sm:bg-background",
    );
    const record = screen.getByTestId(`periods-active-row-${row.id}`);
    const cells = record.querySelectorAll("td");
    const deadlineCell = cells[3];
    expect(deadlineCell).toHaveClass("lg:whitespace-nowrap");
    // Narrower tables wrap instead of sliding under the pinned column.
    expect(deadlineCell).not.toHaveClass("sm:whitespace-nowrap");
    // Below md the columns cannot all fit: nothing is pinned over them.
    expect(actionHeader).toHaveClass("sm:max-md:static", "sm:max-md:shadow-none");
    expect(cells[4]).toHaveClass("sm:max-md:static", "sm:max-md:shadow-none");
    for (const cell of cells) expect(cell).toHaveClass("sm:max-lg:px-2");
    const buttons = screen.getByTestId(`action-edit-${row.id}`).parentElement;
    expect(buttons).toHaveClass("flex-wrap", "lg:flex-nowrap");
    expect(buttons).not.toHaveClass("sm:flex-nowrap");
    const actionCell = cells[4];
    expect(actionCell).toHaveClass(
      "sm:sticky",
      "sm:right-0",
      "sm:z-0",
      "sm:shadow-pinned-column",
      "sm:bg-card",
      "sm:group-hover/row:bg-[var(--color-surface-hover)]",
    );
    expect(actionCell?.className).toContain("sm:group-has-[[data-state=open]]/row:bg-[");
  });

  it("names the row actions by period dates instead of the raw id", () => {
    const row = makeRow({});
    renderTable([row]);

    const group = screen.getByRole("group", {
      name: "Actions for May 4–10, 2026",
    });
    expect(group.getAttribute("aria-label")).not.toContain(row.id);
    expect(
      within(group).getByRole("button", {
        name: "Edit period: May 4–10, 2026",
      }),
    ).toBeInTheDocument();
    expect(
      within(group).getByRole("button", {
        name: "Publish now: May 4–10, 2026",
      }),
    ).toBeInTheDocument();
  });
});

describe("PeriodTable incomplete week links", () => {
  const older = makeRow({
    id: "11111111-1111-4111-8111-111111111121",
    weekLabel: "Week 19",
    periodStatus: "reopened",
    submittedCount: 1,
    totalCount: 4,
  });
  const current = makeRow({
    id: "11111111-1111-4111-8111-111111111122",
    weekLabel: "Week 20",
    periodStart: new Date("2026-05-11T00:00:00Z"),
    periodEnd: new Date("2026-05-17T23:59:59Z"),
    submittedCount: 3,
    totalCount: 7,
  });

  it.each([
    {
      locale: "en",
      prefix: "Open report:",
      names: ["Week 19", "Week 20"],
      ranges: ["May 4–10, 2026", "May 11–17, 2026"],
    },
    {
      locale: "ru",
      prefix: "Открыть отчёт:",
      names: ["Неделя 19", "Неделя 20"],
      ranges: ["4–10 мая 2026", "11–17 мая 2026"],
    },
  ] as const)(
    "opens the selected incomplete week in $locale",
    async ({ locale, prefix, names, ranges }) => {
      render(
        <I18nProvider initialLocale={locale}>
          <PeriodTable
            rows={[current, older]}
            testIdPrefix="active"
            timeZone="Europe/Moscow"
            {...handlers()}
          />
        </I18nProvider>,
      );
      for (const [row, name, range, count] of [
        [older, names[0], ranges[0], "1/4"],
        [current, names[1], ranges[1], "3/7"],
      ] as const) {
        const record = screen.getByTestId(`periods-active-row-${row.id}`);
        const link = within(record).getByRole("link", { name: `${prefix} ${name}, ${range}` });
        expect(link).toHaveTextContent(name);
        expect(link).toHaveAttribute("href", `/head/report/${row.id}`);
        expect(record).toHaveClass("grid", "sm:table-row");
        expect(record.querySelectorAll("td")).toHaveLength(5);
        expect(link.closest("td")).toHaveClass("col-span-full", "min-w-0");
        expect(within(record).getByTestId(`periods-row-${row.id}-progress`)).toHaveTextContent(
          count,
        );
      }
      const olderLink = within(screen.getByTestId(`periods-active-row-${older.id}`)).getByRole(
        "link",
      );
      const activated = vi.fn();
      olderLink.addEventListener("click", (event) => {
        activated(event.defaultPrevented);
        event.preventDefault(); // jsdom does not follow a document navigation.
      });
      const user = userEvent.setup();
      await user.click(olderLink);
      expect(olderLink).toHaveFocus();
      await user.keyboard("{Enter}");
      expect(activated.mock.calls).toEqual([[false], [false]]);
      expect(olderLink).toHaveAttribute("href", `/head/report/${older.id}`);
    },
  );

  it.each([
    ["scheduled", { periodState: "scheduled", submittedCount: 0, totalCount: 6 }],
    ["fully submitted", { periodState: "open", submittedCount: 6, totalCount: 6 }],
    ["no expected submissions", { periodState: "open", submittedCount: 0, totalCount: 0 }],
    ["published", { periodState: "published", periodStatus: "published" }],
    ["archived", { periodState: "archived", periodStatus: "published", archived: true }],
  ] as const)("does not add a report action to a %s row", (_name, overrides) => {
    const row = makeRow(overrides);
    renderTable([row]);
    expect(
      within(screen.getByTestId(`periods-active-row-${row.id}`)).queryByRole("link"),
    ).toBeNull();
  });
});

describe("PeriodTable row actions", () => {
  it("puts archive and delete in the labeled menu and passes the menu trigger", async () => {
    const row = makeRow({ canArchive: true });
    const actions = renderTable([row]);
    const user = userEvent.setup();

    const trigger = screen.getByTestId(`action-menu-trigger-${row.id}`);
    await user.click(trigger);
    expect(screen.getByRole("menuitem", { name: "Archive" })).toHaveAttribute(
      "data-variant",
      "default",
    );
    const deleteItem = screen.getByRole("menuitem", { name: "Delete" });
    expect(deleteItem).toHaveAttribute("data-variant", "destructive");

    await user.click(screen.getByRole("menuitem", { name: "Archive" }));
    expect(actions.onArchive).toHaveBeenCalledWith(row, trigger);

    await user.click(trigger);
    await user.click(screen.getByRole("menuitem", { name: "Delete" }));
    expect(actions.onDelete).toHaveBeenCalledWith(row, trigger);
  });

  it("offers restore from archive as the primary action on archived rows", () => {
    const row = makeRow({
      periodState: "archived",
      periodStatus: "published",
      archived: true,
    });
    renderTable([row]);

    const restore = screen.getByTestId(`action-unarchive-${row.id}`);
    expect(restore).toHaveTextContent("Restore from archive");
    expect(restore).toHaveAccessibleName("Restore from archive: May 4–10, 2026");
    expect(restore).toHaveAttribute("data-variant", "outline");
    expect(screen.queryByTestId(`action-menu-trigger-${row.id}`)).not.toBeInTheDocument();
  });

  it("never renders an unavailable delete action", async () => {
    const published = makeRow({
      periodState: "published",
      periodStatus: "published",
      canArchive: true,
    });
    renderTable([published]);
    const user = userEvent.setup();

    await user.click(screen.getByTestId(`action-menu-trigger-${published.id}`));
    expect(screen.getByRole("menuitem", { name: "Archive" })).toBeInTheDocument();
    expect(screen.queryByTestId(`action-delete-${published.id}`)).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Delete" })).not.toBeInTheDocument();
  });
});

describe("PeriodTable progress tones", () => {
  const now = new Date("2026-05-08T12:00:00Z");

  it("shows Not started for scheduled periods in a neutral tone", () => {
    const row = makeRow({
      periodState: "scheduled",
      periodStatus: "open",
      submittedCount: 0,
      totalCount: 6,
    });
    renderTable([row], { now });

    const progress = screen.getByTestId(`periods-row-${row.id}-progress`);
    expect(progress).toHaveTextContent("Not started");
    expect(progress).toHaveAttribute("data-progress-tone", "neutral");
  });

  it("stays neutral more than a day before the deadline", () => {
    const row = makeRow({
      submittedCount: 2,
      totalCount: 6,
      deadline: new Date(now.getTime() + 48 * 3_600_000),
    });
    renderTable([row], { now });

    expect(screen.getByTestId(`periods-row-${row.id}-progress`)).toHaveAttribute(
      "data-progress-tone",
      "neutral",
    );
  });

  it("turns amber during the final day before the deadline", () => {
    const row = makeRow({
      submittedCount: 2,
      totalCount: 6,
      deadline: new Date(now.getTime() + 12 * 3_600_000),
    });
    renderTable([row], { now });

    expect(screen.getByTestId(`periods-row-${row.id}-progress`)).toHaveAttribute(
      "data-progress-tone",
      "amber",
    );
  });

  it("turns red only after the deadline passes", () => {
    const row = makeRow({
      submittedCount: 2,
      totalCount: 6,
      deadline: new Date(now.getTime() - 3_600_000),
    });
    renderTable([row], { now });

    expect(screen.getByTestId(`periods-row-${row.id}-progress`)).toHaveAttribute(
      "data-progress-tone",
      "red",
    );
  });

  it("uses the success tone once everyone submitted", () => {
    const row = makeRow({
      submittedCount: 6,
      totalCount: 6,
      deadline: new Date(now.getTime() + 12 * 3_600_000),
    });
    renderTable([row], { now });

    expect(screen.getByTestId(`periods-row-${row.id}-progress`)).toHaveAttribute(
      "data-progress-tone",
      "success",
    );
  });
});
