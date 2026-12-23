import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import { expectDefined } from "../../../../test-utils/expect-defined";
import type { SlideGridModel } from "../../model/slide-grid-authors/slide-grid-model";
import type { GridProductCard } from "../../model/slide-grid-authors/slide-grid-products";
import { SlideGridHeader, SlideLegend, SlidePriorityStrip } from "./slide-article-header";

const productCard = (id: string): GridProductCard => ({
  id,
  name: `Product ${id}`,
  status: null,
  unbackedMark: null,
  noData: false,
  subsections: [],
});

const offTrackGrid: SlideGridModel = {
  authors: [],
  showOwnerMarks: true,
  worstStatus: "red",
  counters: { current: 1, risks: 1, priorities: 0 },
  onTrack: { on: 0, total: 2 },
  priorityStrip: [],
  products: [productCard("p1"), productCard("p2")],
};

describe("SlideGridHeader", () => {
  it("lets the owner title wrap on mobile while retaining the desktop treatment", () => {
    const ownerName = "Customer Insights and Reporting Platform";
    render(<SlideGridHeader ownerName={ownerName} grid={offTrackGrid} />);

    const title = screen.getByRole("heading", { name: ownerName });
    expect(title).toHaveClass("break-words", "sm:truncate");
    expect(title).not.toHaveClass("truncate");
  });

  it("uses the accessible blocked status background when products are off track", () => {
    render(<SlideGridHeader ownerName="Owner" grid={offTrackGrid} />);

    expect(screen.getByTestId("slide-on-track-chip")).toHaveClass(
      "bg-[var(--color-status-blocked-bg)]",
    );
  });

  it("omits the on-track chip on a single-product slide", () => {
    render(
      <SlideGridHeader
        ownerName="Owner"
        grid={{ ...offTrackGrid, products: [productCard("p1")], onTrack: { on: 0, total: 1 } }}
      />,
    );

    expect(screen.queryByTestId("slide-on-track-chip")).not.toBeInTheDocument();
  });

  it("keeps the on-track chip when several products share only one status", () => {
    render(
      <SlideGridHeader
        ownerName="Owner"
        grid={{ ...offTrackGrid, onTrack: { on: 0, total: 1 } }}
      />,
    );

    expect(screen.getByTestId("slide-on-track-chip")).toHaveTextContent("0 of 1 products on track");
  });

  it("omits the on-track chip when no product carries a status", () => {
    render(
      <SlideGridHeader
        ownerName="Owner"
        grid={{ ...offTrackGrid, onTrack: { on: 0, total: 0 } }}
      />,
    );

    expect(screen.queryByTestId("slide-on-track-chip")).not.toBeInTheDocument();
  });

  it.each([
    { count: 0, riskLabel: "0 risks", priorityLabel: "0 priorities" },
    { count: 1, riskLabel: "1 risk", priorityLabel: "1 priority" },
    { count: 2, riskLabel: "2 risks", priorityLabel: "2 priorities" },
  ])(
    "inflects risk and priority labels for count $count",
    ({ count, riskLabel, priorityLabel }) => {
      render(
        <SlideGridHeader
          ownerName="Owner"
          grid={{
            ...offTrackGrid,
            counters: { current: 1, risks: count, priorities: count },
          }}
        />,
      );

      expect(screen.getByTestId("slide-metric-risk")).toHaveTextContent(riskLabel);
      expect(screen.getByTestId("slide-metric-priority")).toHaveTextContent(priorityLabel);
    },
  );

  it("renders Russian plural metrics, on-track chip, and legend roles when locale is ru", () => {
    render(
      <I18nProvider initialLocale="ru">
        <SlideGridHeader
          ownerName="Иван Иванов"
          grid={{
            ...offTrackGrid,
            counters: { current: 2, risks: 5, priorities: 1 },
            onTrack: { on: 1, total: 3 },
          }}
        />
        <SlideLegend
          authors={[
            {
              id: "u1",
              name: "Иван Иванов",
              initials: "ИИ",
              role: "lead",
              colorIndex: 0,
              isOwner: true,
            },
          ]}
        />
      </I18nProvider>,
    );

    expect(screen.getByTestId("slide-metric-current")).toHaveTextContent("2 текущие");
    expect(screen.getByTestId("slide-metric-risk")).toHaveTextContent("5 рисков");
    expect(screen.getByTestId("slide-metric-priority")).toHaveTextContent("1 приоритет");
    expect(screen.getByTestId("slide-on-track-chip")).toHaveTextContent(
      "В графике: 1 из 3 продуктов",
    );
    expect(screen.getByTestId("slide-legend")).toHaveTextContent("Лид");
  });
});

describe("SlidePriorityStrip", () => {
  it("shows full mobile priority text while keeping desktop details reachable", () => {
    const text = "Long priority ".repeat(30).trim();
    const grid: SlideGridModel = {
      ...offTrackGrid,
      priorityStrip: [
        {
          id: "i1",
          rank: 1,
          text,
          productId: "p1",
          productName: "Product",
          authorId: "a1",
        },
      ],
    };
    render(<SlidePriorityStrip grid={grid} authorsById={new Map()} />);

    const body = screen.getByText(text);
    expect(body).toBeInTheDocument();
    expect(body).not.toHaveClass("line-clamp-3");
    expect(body).toHaveClass("sm:line-clamp-3");
  });

  it("opens the full priority text on focus when the clamp cuts it", async () => {
    const text = "Long priority ".repeat(30).trim();
    const grid: SlideGridModel = {
      ...offTrackGrid,
      priorityStrip: [
        {
          id: "i1",
          rank: 1,
          text,
          productId: "p1",
          productName: "Product",
          authorId: "a1",
        },
      ],
    };
    const { rerender } = render(<SlidePriorityStrip grid={grid} authorsById={new Map()} />);
    const body = screen.getByText(text);
    Object.defineProperty(body, "scrollHeight", { configurable: true, value: 120 });
    Object.defineProperty(body, "clientHeight", { configurable: true, value: 48 });
    rerender(<SlidePriorityStrip grid={grid} authorsById={new Map()} />);

    expect(body).toHaveAttribute("tabindex", "0");
    body.focus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent(text);
  });

  it("keeps the rank badge to the rank and wraps the author name on its own line", () => {
    const author = {
      id: "a1",
      name: "Константинопольский Вадим Петрович",
      initials: "КВ",
      colorIndex: 1,
      isOwner: false,
    };
    const grid: SlideGridModel = {
      ...offTrackGrid,
      priorityStrip: [
        {
          id: "i1",
          rank: 1,
          text: "Ship the export",
          productId: "p1",
          productName: "Product",
          authorId: author.id,
        },
      ],
    };
    render(<SlidePriorityStrip grid={grid} authorsById={new Map([[author.id, author]])} />);

    const badge = screen.getByTestId("slide-priority-rank-badge");
    expect(badge).toHaveTextContent("P1");
    expect(badge).not.toHaveTextContent("Константинопольский");
    const name = screen.getByTestId("slide-priority-author-name");
    expect(name).toHaveTextContent("Константинопольский В.П.");
    expect(name).toHaveClass("min-w-0", "break-words");
    const body = screen.getByText("Ship the export");
    expect(body).toHaveClass("min-w-0", "flex-1");
    const card = expectDefined(badge.closest("div.rounded-md"));
    expect(card).toHaveClass("min-w-0");
    expect(card).not.toHaveClass("sm:flex-1");
  });

  it("gives priority cards equal tracks so a short last row matches the first row width", () => {
    const cards = ["a", "b", "c", "d", "e"].map((id, index) => ({
      id,
      rank: index + 1,
      text: `Priority ${id}`,
      productId: "p1",
      productName: "Product",
      authorId: "a1",
    }));
    const grid: SlideGridModel = { ...offTrackGrid, priorityStrip: cards };
    render(<SlidePriorityStrip grid={grid} authorsById={new Map()} />);

    const strip = screen.getByTestId("slide-priority-strip");
    expect(strip).toHaveClass(
      "grid",
      "grid-cols-[repeat(auto-fill,minmax(min(100%,16.25rem),1fr))]",
    );
    const cardElements = screen
      .getAllByText(/^Priority [a-e]$/)
      .map((text) => text.closest("div.rounded-md"));
    expect(cardElements).toHaveLength(5);
    for (const card of cardElements) {
      expect(card).not.toHaveClass("sm:flex-1");
      expect(card).not.toHaveClass("w-full");
    }
  });
});

describe("SlideLegend", () => {
  it("hides initials from assistive technology and provides screen-reader full name", () => {
    const authors = [
      {
        id: "u1",
        name: "Ivan Ivanov",
        initials: "II",
        role: "Lead",
        colorIndex: 0,
        isOwner: false,
      },
    ];
    render(<SlideLegend authors={authors} />);

    const legend = screen.getByTestId("slide-legend");
    expect(legend).toBeInTheDocument();

    const initials = screen.getByText("II");
    expect(initials).toHaveAttribute("aria-hidden", "true");

    const srName = screen.getByText("Ivan Ivanov", { selector: ".sr-only" });
    expect(srName).toBeInTheDocument();
  });
});
