import { fireEvent, render as rtlRender, screen, within } from "@testing-library/react";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import { SdlcTooltipProvider } from "../../../../shared/ui/feedback/sdlc-tooltip";
import { expectDefined } from "../../../../test-utils/expect-defined.js";
import { buildSectionSlideModel } from "../../model/section-slide-model/section-slide-model";
import { StatusSlideDeck } from "./status-slide-deck";
import { foreignContributor, item, makeSection, risk } from "./status-slide-deck.fixtures.js";

function render(ui: ReactElement) {
  return rtlRender(ui, { wrapper: SdlcTooltipProvider });
}

function renderDeck(section: ReportSectionReadModel, mode: "lead" | "head" = "lead") {
  const slide = buildSectionSlideModel(section);
  const onSelect = vi.fn();
  render(<StatusSlideDeck slides={[slide]} selectedIndex={0} onSelect={onSelect} mode={mode} />);
  return { onSelect };
}

describe("StatusSlideDeck — by-product grid article", () => {
  it("keeps the lead carousel slot for a single slide", () => {
    renderDeck(makeSection());

    expect(screen.getByRole("group", { name: "Slide carousel controls" })).toBeVisible();
    expect(screen.getByText("1 / 1")).toBeVisible();
    expect(screen.getByRole("button", { name: "Previous slide" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next slide" })).toBeDisabled();
  });

  it("keeps the head selector slot for a single slide", () => {
    renderDeck(makeSection(), "head");

    expect(screen.getByTestId("head-slide-carousel")).toBeVisible();
    expect(screen.getByRole("button", { name: "Enter fullscreen" })).toBeVisible();
  });

  it("does not add a second fullscreen control when the head shell hosts it", () => {
    const slide = buildSectionSlideModel(makeSection());

    render(
      <StatusSlideDeck
        slides={[slide]}
        selectedIndex={0}
        onSelect={vi.fn()}
        mode="head"
        isFullscreen={false}
        onToggle={vi.fn()}
        toolbar={<button type="button">Hosted fullscreen</button>}
      />,
    );

    expect(screen.getByRole("button", { name: "Hosted fullscreen" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Enter fullscreen" })).not.toBeInTheDocument();
  });

  it("renders one column-header row and one card per product", () => {
    renderDeck(
      makeSection({
        items: [item(), item({ projectId: "p2", text: "portal item" })],
      }),
    );
    expect(screen.getAllByTestId("slide-column-headers")).toHaveLength(1);
    expect(screen.getAllByTestId("slide-product-card")).toHaveLength(2);
    expect(screen.getByText("own item")).toBeInTheDocument();
    expect(screen.getByText("portal item")).toBeInTheDocument();
    expect(screen.getByTestId("lead-slides-deck")).toHaveAttribute(
      "data-layout-key",
      "status-slide-deck",
    );
    expect(screen.getByTestId("slide-article")).toHaveAttribute("data-layout-key", "slide-article");
  });

  it.each(["lead", "head"] as const)(
    "labels every stacked mobile category on the %s deck without moving records",
    (mode) => {
      renderDeck(
        makeSection({
          items: [item(), item({ type: "next", text: "next item" })],
          risks: [risk()],
          decisions: [
            {
              id: "decision-1",
              text: "own decision",
              owner: "",
              impact: "",
              productId: "p1",
            },
          ],
        }),
        mode,
      );

      expect(screen.getByTestId("slide-article")).toHaveClass(
        "min-w-0",
        "lg:min-w-[var(--slide-canvas-min-w)]",
      );
      expect(screen.getByTestId("slide-column-headers")).toHaveClass("hidden", "sm:grid");
      const card = expectDefined(screen.getAllByTestId("slide-product-card")[0]);
      const headings = within(card).getAllByRole("heading", { level: 4 });
      expect(headings.map((heading) => heading.textContent)).toEqual([
        "Current work",
        "Next focus",
        "Risks",
        "Decisions",
      ]);
      for (const [label, text] of [
        ["Current work", "own item"],
        ["Next focus", "next item"],
        ["Risks", "own risk"],
        ["Decisions", "own decision"],
      ] as const) {
        const heading = within(card).getByRole("heading", { name: label });
        expect(heading).toHaveClass("sm:hidden");
        expect(heading.parentElement?.parentElement).toHaveClass(
          "grid-cols-1",
          "sm:grid-cols-[minmax(0,1.35fr)_minmax(0,1.25fr)_minmax(0,0.85fr)_minmax(0,0.85fr)]",
        );
        expect(heading.parentElement).toContainElement(within(card).getByLabelText(label));
        expect(within(card).getByLabelText(label)).toHaveTextContent(text);
      }
    },
  );

  it("renders every row without count-based truncation", () => {
    const many = Array.from({ length: 12 }, (_, i) => item({ text: `row number ${String(i)}` }));
    renderDeck(makeSection({ items: many }));
    for (const row of many) {
      expect(screen.getByText(row.text)).toBeInTheDocument();
    }
  });

  it("keeps DOM order Current → Next → Risks → Decisions and dashes empty cells", () => {
    renderDeck(makeSection({ items: [item()] }));
    const card = expectDefined(screen.getAllByTestId("slide-product-card")[0]);
    const cells = within(card).getAllByLabelText(
      /^(No )?(Current work|Next focus|Risks|Decisions)$/,
    );
    expect(cells.map((cell) => cell.getAttribute("aria-label"))).toEqual([
      "Current work",
      "No Next focus",
      "No Risks",
      "No Decisions",
    ]);
    expect(within(card).getAllByText("—").length).toBeGreaterThanOrEqual(3);
  });

  it("collapses a product with no records into the no-data row", () => {
    renderDeck(makeSection({ items: [item()] }));
    const empty = screen.getByTestId("slide-product-empty");
    expect(empty).toHaveTextContent("Data Portal");
    expect(empty).toHaveTextContent("no status for this period");
  });

  it("shows the record author on every row of a same-author series", () => {
    renderDeck(
      makeSection({
        items: [item({ text: "first" }), item({ text: "second" })],
      }),
    );
    const card = expectDefined(screen.getAllByTestId("slide-product-card")[0]);
    expect(within(card).getAllByTestId("slide-author-badge")).toHaveLength(2);
  });

  it("keeps row attribution while omitting scope-level owner marks in Mine", () => {
    const slide = buildSectionSlideModel(
      makeSection({
        items: [item({ text: "mine row", priorityRank: 1 })],
      }),
      { showOwnerBadges: false },
    );
    render(<StatusSlideDeck slides={[slide]} selectedIndex={0} onSelect={vi.fn()} mode="lead" />);

    expect(screen.getAllByText("mine row")).toHaveLength(2);
    expect(screen.getByTestId("slide-author-badge")).toHaveTextContent("ИВ");
    expect(screen.queryByTestId("slide-priority-author-badge")).not.toBeInTheDocument();
    const mineRankBadge = screen.getByTestId("slide-priority-rank-badge");
    expect(mineRankBadge).toHaveStyle({
      background: "var(--color-priority-row-bg)",
    });
    expect(mineRankBadge).not.toHaveStyle({
      background: "var(--slide-author-0)",
    });
    expect(screen.queryByTestId("slide-legend")).not.toBeInTheDocument();
  });

  it("keeps owner and contributor attribution across an Everyone slide model", () => {
    const slide = buildSectionSlideModel(
      makeSection({
        items: [item({ text: "everyone row", priorityRank: 1 })],
      }),
      { foreign: [foreignContributor()], showOwnerBadges: true },
    );
    render(<StatusSlideDeck slides={[slide]} selectedIndex={0} onSelect={vi.fn()} mode="lead" />);

    const authorBadges = screen.getAllByTestId("slide-author-badge");
    expect(authorBadges).toHaveLength(2);
    const ownerBadge = expectDefined(
      authorBadges.find((badge) => badge.textContent.includes("ИВ")),
    );
    expect(ownerBadge).toHaveStyle({
      background: "var(--slide-author-0)",
    });
    expect(ownerBadge).toHaveTextContent("ИВ");
    const contributorBadge = expectDefined(
      authorBadges.find((badge) => badge.textContent.includes("ПП")),
    );
    expect(contributorBadge).toHaveStyle({
      background: "var(--slide-author-1)",
    });
    expect(contributorBadge).toHaveTextContent("ПП");

    const priorityAuthorBadge = screen.getByTestId("slide-priority-author-badge");
    expect(priorityAuthorBadge).toHaveStyle({
      background: "var(--slide-author-0)",
    });
    expect(priorityAuthorBadge).toHaveTextContent("ИВ");
    expect(screen.getByTestId("slide-priority-rank-badge")).toHaveStyle({
      background: "var(--slide-author-0)",
    });
    expect(screen.getByTestId("slide-legend")).toHaveTextContent("Ильин В.П.");
    expect(screen.getByTestId("slide-legend")).toHaveTextContent("Петров П.П.");
  });

  it("keeps multi-author attribution in the shared Head/Viewer deck", () => {
    const slide = buildSectionSlideModel(makeSection({ items: [item({ text: "owner row" })] }), {
      foreign: [foreignContributor()],
    });
    render(<StatusSlideDeck slides={[slide]} selectedIndex={0} onSelect={vi.fn()} mode="head" />);

    expect(screen.getAllByTestId("slide-author-badge")).toHaveLength(2);
    expect(screen.getByTestId("slide-legend")).toHaveTextContent("Ильин В.П.");
    expect(screen.getByTestId("slide-legend")).toHaveTextContent("Петров П.П.");
  });

  it("keeps the wide lead canvas inside a local horizontal scroll host", () => {
    renderDeck(makeSection({ items: [item()] }));

    expect(screen.getByTestId("lead-slides-deck")).toHaveClass("min-w-0", "max-w-full");
    expect(screen.getByTestId("lead-slide-scroll-host")).toHaveClass(
      "min-w-0",
      "max-w-full",
      "relative",
      "overflow-x-auto",
    );
  });

  it("keeps the wide head canvas inside an identified local scroll host", () => {
    renderDeck(makeSection({ items: [item()] }), "head");

    const host = screen.getByTestId("head-slide-scroll-host");
    expect(host).toHaveClass("relative", "overflow-auto");
    expect(host).toContainElement(screen.getByTestId("slide-article"));
  });

  it("shows status glyphs inside each row with hidden status words and a footer legend", () => {
    renderDeck(
      makeSection({
        items: [
          item({ text: "done row", workflowStatus: "done" }),
          item({ text: "paused row", workflowStatus: "paused" }),
          item({ text: "planned row", type: "next", workflowStatus: "planned" }),
          item({ text: "postponed row", type: "next", workflowStatus: "postponed" }),
        ],
        risks: [risk({ risk: "yellow risk" }), risk({ risk: "hard blocker", severity: "blocked" })],
      }),
    );
    const rows = [
      { text: "done row", tone: "completed", word: "Done" },
      { text: "paused row", tone: "paused", word: "Paused" },
      { text: "planned row", tone: "planned", word: "Planned" },
      { text: "postponed row", tone: "postponed", word: "Postponed" },
      { text: "yellow risk", tone: "at-risk", word: "At risk" },
      { text: "hard blocker", tone: "blocked", word: "Blocked" },
    ] as const;
    for (const { text, tone, word } of rows) {
      const row = expectDefined(screen.getByText(text).closest("li"));
      expect(within(row).getByTestId(`slide-row-status-${tone}`)).toBeInTheDocument();
      expect(within(row).getByText(word)).toHaveClass("sr-only");
    }
    const legend = screen.getByTestId("slide-status-legend");
    for (const { tone, word } of rows) {
      expect(within(legend).getByTestId(`slide-row-status-${tone}`)).toBeInTheDocument();
      expect(legend).toHaveTextContent(word);
    }
  });

  it("renders a planned next-week row as planned and never as in progress", () => {
    const slide = buildSectionSlideModel(
      makeSection({
        items: [item({ text: "next week plan", type: "next", workflowStatus: "planned" })],
      }),
      { locale: "ru" },
    );
    render(
      <I18nProvider initialLocale="ru">
        <StatusSlideDeck slides={[slide]} selectedIndex={0} onSelect={vi.fn()} mode="lead" />
      </I18nProvider>,
    );

    const nextCell = screen.getByLabelText("Планы далее");
    expect(nextCell).not.toHaveTextContent("В работе");
    expect(nextCell).toHaveTextContent("Запланировано");
    const row = expectDefined(screen.getByText("next week plan").closest("li"));
    expect(within(row).getByTestId("slide-row-status-planned")).toBeInTheDocument();
    expect(within(row).getByRole("button")).toHaveAccessibleName(/Запланировано/);
    const legend = screen.getByTestId("slide-status-legend");
    expect(legend).not.toHaveTextContent("В работе");
    expect(legend).toHaveTextContent("Запланировано");
  });

  it("collapses a record-less project subsection to its header row", () => {
    renderDeck(
      makeSection({
        activities: [
          {
            activityId: "act-1",
            activityName: "Поддержка",
            status: "green",
            derivedStatus: null,
            linkedProducts: [{ productId: "p1", productName: "Alpha" }],
          },
        ],
      }),
    );
    expect(screen.getByText("Поддержка")).toBeInTheDocument();
    // No em-dash grid under the status-only project header.
    expect(screen.queryByLabelText("No Current work")).not.toBeInTheDocument();
  });

  it("renders the stage legend for stages present on the slide", () => {
    renderDeck(makeSection({ items: [item({ stageNames: ["Testing"] })] }));
    expect(screen.getByTestId("slide-stage-legend")).toHaveTextContent("Testing");
  });

  it("renders the priority strip ascending", () => {
    renderDeck(
      makeSection({
        items: [
          item({ text: "second priority", priorityRank: 2 }),
          item({ text: "top priority", priorityRank: 1, projectId: "p2" }),
        ],
      }),
    );
    const strip = screen.getByTestId("slide-priority-strip");
    const labels = within(strip)
      .getAllByTestId("slide-priority-rank-badge")
      .map((el) => el.textContent);
    expect(labels).toEqual(["P1", "P2"]);
    expect(
      within(strip)
        .getAllByTestId("slide-priority-author-name")
        .map((el) => el.textContent),
    ).toEqual(["Ильин В.П.", "Ильин В.П."]);
  });

  it("suppresses the on-track chip when no product carries a status", () => {
    // Without a product status the chip has no denominator and must
    // self-suppress rather than show "0 of 0".
    renderDeck(
      makeSection({
        items: [item(), item({ projectId: "p2", text: "portal item" })],
      }),
    );
    expect(screen.queryByTestId("slide-on-track-chip")).not.toBeInTheDocument();
  });

  it("does not repeat the product name or a 0 of 1 chip on a single-product slide", () => {
    const section = makeSection({
      projects: [
        { projectId: "p1", projectName: "Core Product", trafficLight: "green", ownedStages: [] },
      ],
      items: [item({ text: "top priority", priorityRank: 1, projectId: "p1" })],
    });
    const slide = { ...buildSectionSlideModel(section), ownerRole: "product" as const };
    render(<StatusSlideDeck slides={[slide]} selectedIndex={0} onSelect={vi.fn()} mode="head" />);

    const card = screen.getByTestId("slide-product-card");
    expect(within(card).queryByTitle("Core Product")).not.toBeInTheDocument();
    expect(screen.queryByTestId("slide-on-track-chip")).not.toBeInTheDocument();
    expect(screen.queryByText("0 of 1 products on track")).not.toBeInTheDocument();
    const strip = screen.getByTestId("slide-priority-strip");
    expect(within(strip).queryByText("Core Product")).not.toBeInTheDocument();
    expect(within(strip).getByTestId("slide-priority-rank-badge")).toHaveTextContent("P1");
  });

  it("renders the legend with the owner's role suffix", () => {
    renderDeck(makeSection({ items: [item()] }));
    expect(screen.getByTestId("slide-legend")).toHaveTextContent("· Reporter");
  });

  it("always shows every product — no view-mode toggle", () => {
    renderDeck(
      makeSection({
        items: [item(), item({ projectId: "p2", text: "portal item" })],
      }),
    );
    expect(screen.getAllByTestId("slide-product-card")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Product" })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Slide view mode" })).not.toBeInTheDocument();
  });

  it("renders the head deck through the same article", () => {
    renderDeck(makeSection({ items: [item()] }), "head");
    expect(screen.getByTestId("slide-article")).toBeInTheDocument();
    expect(screen.getAllByTestId("slide-column-headers")).toHaveLength(1);
  });

  it("navigates slides with arrow keys", () => {
    const slideA = buildSectionSlideModel(makeSection({ items: [item()] }));
    const slideB = buildSectionSlideModel(
      makeSection({ reportSectionId: "sec-2", authorName: "Петров М.К." }),
    );
    const onSelect = vi.fn();
    render(
      <StatusSlideDeck
        slides={[slideA, slideB]}
        selectedIndex={0}
        onSelect={onSelect}
        mode="lead"
      />,
    );
    fireEvent.keyDown(screen.getByTestId("lead-slides-deck"), {
      key: "ArrowRight",
    });
    expect(onSelect).toHaveBeenCalledWith(1);
  });

  it("preserves arrow-key editing in hero controls", () => {
    const slide = buildSectionSlideModel(makeSection({ items: [item()] }));
    const onSelect = vi.fn();
    render(
      <StatusSlideDeck
        slides={[slide]}
        selectedIndex={0}
        onSelect={onSelect}
        mode="lead"
        heroControls={
          <>
            <input aria-label="Inline title" />
            <textarea aria-label="Inline notes" />
            <select aria-label="Inline scope">
              <option>own</option>
              <option>product</option>
            </select>
            <div contentEditable aria-label="Inline rich text" />
          </>
        }
      />,
    );

    for (const control of [
      screen.getByRole("textbox", { name: "Inline title" }),
      screen.getByRole("textbox", { name: "Inline notes" }),
      screen.getByRole("combobox", { name: "Inline scope" }),
      screen.getByLabelText("Inline rich text"),
    ]) {
      const event = new KeyboardEvent("keydown", {
        key: "ArrowRight",
        bubbles: true,
        cancelable: true,
      });
      fireEvent(control, event);
      expect(event.defaultPrevented).toBe(false);
    }
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("prevents the browser default when an arrow key navigates the deck", () => {
    const slide = buildSectionSlideModel(makeSection({ items: [item()] }));
    render(<StatusSlideDeck slides={[slide]} selectedIndex={0} onSelect={vi.fn()} mode="lead" />);
    const event = new KeyboardEvent("keydown", {
      key: "ArrowLeft",
      bubbles: true,
      cancelable: true,
    });

    fireEvent(screen.getByTestId("lead-slides-deck"), event);

    expect(event.defaultPrevented).toBe(true);
  });
});
