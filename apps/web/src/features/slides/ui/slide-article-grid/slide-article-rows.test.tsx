import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SdlcTooltipProvider } from "../../../../shared/ui/feedback/sdlc-tooltip";
import { expectDefined } from "../../../../test-utils/expect-defined";
import type {
  GridAuthor,
  GridRow,
  SlideGridModel,
} from "../../model/slide-grid-authors/slide-grid-model";
import { AuthorBadge } from "../slide-row-marks/slide-row-marks";
import { SlidePriorityStrip } from "./slide-article-header";
import { SlideCell } from "./slide-article-rows";

const AUTHOR: GridAuthor = {
  id: "author-1",
  name: "Вадим Иванов",
  initials: "ВИ",
  colorIndex: 2,
  isOwner: true,
};

const authorsById = new Map<string, GridAuthor>([[AUTHOR.id, AUTHOR]]);

afterEach(() => vi.useRealTimers());

async function flushTooltipTimer(): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
  });
}

const ROW: GridRow = {
  id: "row-1",
  text: "A long onboarding write-up that clamps at two lines on the slide",
  authorId: AUTHOR.id,
  tone: "paused",
  hoverLabel: "Paused",
  stageNames: [],
};

describe("AuthorBadge tooltip", () => {
  it("uses the canonical short name and role", async () => {
    render(
      <SdlcTooltipProvider>
        <AuthorBadge author={{ ...AUTHOR, name: "Ильин Василий Петрович", role: "Lead" }} />
      </SdlcTooltipProvider>,
    );
    fireEvent.pointerMove(screen.getByTestId("slide-author-badge"), { pointerType: "mouse" });
    const tooltip = await screen.findByRole("tooltip");
    expect(tooltip).toHaveTextContent("Ильин В.П. · Lead");
    expect(tooltip).not.toHaveTextContent("Василий");
  });
});

describe("SlideCell row hover", () => {
  it("shows no repeating tooltip on row hover or focus", async () => {
    vi.useFakeTimers();
    render(
      <SdlcTooltipProvider>
        <SlideCell rows={[ROW]} authorsById={authorsById} showStages={false} label="Current work" />
      </SdlcTooltipProvider>,
    );
    fireEvent.pointerMove(screen.getByTestId("slide-row-content"), { pointerType: "mouse" });
    await flushTooltipTimer();
    expect(screen.queryByRole("tooltip")).toBeNull();

    const disclosure = screen.getByRole("button", { name: /expand full details for paused/i });
    act(() => {
      disclosure.focus();
    });
    await flushTooltipTimer();
    expect(screen.queryByRole("tooltip")).toBeNull();
    expect(disclosure).toHaveTextContent(ROW.text);
  });

  it("shows one tooltip when an author or stage badge receives focus", async () => {
    render(
      <SdlcTooltipProvider>
        <SlideCell
          rows={[{ ...ROW, stageNames: ["Development"] }]}
          authorsById={authorsById}
          showStages
          label="Current work"
        />
      </SdlcTooltipProvider>,
    );

    const authorBadge = screen.getByTestId("slide-author-badge");
    authorBadge.focus();
    expect(await screen.findAllByRole("tooltip")).toHaveLength(1);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Вадим И.");

    const stageTrigger = screen
      .getByTestId("slide-stage-watermarks")
      .querySelector<HTMLElement>("[tabindex='0']");
    expect(stageTrigger).not.toBeNull();
    stageTrigger?.focus();
    expect(await screen.findAllByRole("tooltip")).toHaveLength(1);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Development");
  });

  it("opens editable rows on double-click and through the expanded Edit action", async () => {
    const user = userEvent.setup();
    const onRowActivate = vi.fn();
    const editableRow: GridRow = {
      ...ROW,
      editableRef: { kind: "item", stableId: "item-stable-1" },
    };
    render(
      <SdlcTooltipProvider>
        <SlideCell
          rows={[editableRow]}
          authorsById={authorsById}
          showStages={false}
          label="Current work"
          onRowActivate={onRowActivate}
        />
      </SdlcTooltipProvider>,
    );
    const disclosure = screen.getByRole("button", {
      name: /expand full details for paused/i,
    });
    await user.dblClick(disclosure);
    expect(onRowActivate).toHaveBeenCalledTimes(1);
    expect(onRowActivate).toHaveBeenNthCalledWith(1, {
      kind: "item",
      stableId: "item-stable-1",
    });

    await user.click(disclosure);
    await user.click(screen.getByRole("button", { name: /edit paused/i }));
    expect(onRowActivate).toHaveBeenCalledTimes(2);
  });

  it("keeps full risk prose open for keyboard reading and restores disclosure focus on Escape", async () => {
    const user = userEvent.setup();
    const riskRow: GridRow = {
      ...ROW,
      id: "risk-1",
      text: "A release dependency with enough context to require persistent reading",
      tone: "at-risk",
      hoverLabel: "At risk",
      details: [
        { label: "Impact", text: "The customer rollout pauses" },
        { label: "Mitigation", text: "Escalate to the platform lead" },
      ],
    };
    render(
      <SdlcTooltipProvider>
        <SlideCell rows={[riskRow]} authorsById={authorsById} showStages={false} label="Risks" />
      </SdlcTooltipProvider>,
    );

    const disclosure = screen.getByRole("button", {
      name: /expand full details for at risk/i,
    });
    const controlledId = disclosure.getAttribute("aria-controls");
    expect(controlledId).not.toBeNull();
    const controlled = document.getElementById(controlledId ?? "");
    expect(controlled).not.toBeNull();
    expect(screen.getByText(riskRow.text)).not.toHaveClass("line-clamp-4");
    expect(screen.getByText(riskRow.text)).not.toHaveClass("md:line-clamp-2");
    expect(disclosure).toHaveAttribute("aria-expanded", "false");

    vi.useFakeTimers();
    fireEvent.pointerMove(screen.getByTestId("slide-row-content"), { pointerType: "mouse" });
    await flushTooltipTimer();
    expect(screen.queryByRole("tooltip")).toBeNull();
    vi.useRealTimers();

    await user.tab();
    expect(disclosure).toHaveFocus();
    await user.keyboard("{Enter}");

    expect(disclosure).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(riskRow.text)).not.toHaveClass("line-clamp-4");
    expect(screen.getByText("The customer rollout pauses")).toBeVisible();
    expect(screen.getByText("Escalate to the platform lead")).toBeVisible();

    await user.keyboard("{Escape}");
    expect(disclosure).toHaveAttribute("aria-expanded", "false");
    expect(disclosure).toHaveFocus();
    expect(controlled).not.toBeVisible();
    expect(screen.queryByText("The customer rollout pauses")).toBeNull();
  });

  it.each([
    ["Next", "Prepare a detailed rollout and support handoff"],
    ["Decision", "Keep the current release window and fallback"],
  ])("offers the same persistent disclosure for long %s rows", (label, text) => {
    render(
      <SdlcTooltipProvider>
        <SlideCell
          rows={[{ ...ROW, id: label, text, hoverLabel: label }]}
          authorsById={authorsById}
          showStages={false}
          label={label}
        />
      </SdlcTooltipProvider>,
    );

    expect(
      screen.getByRole("button", {
        name: new RegExp(`expand full details for ${label}`, "i"),
      }),
    ).toHaveAttribute("aria-expanded", "false");
  });

  it("keeps disclosure separate from editable row activation", async () => {
    const user = userEvent.setup();
    const onRowActivate = vi.fn();
    const editableRow: GridRow = {
      ...ROW,
      editableRef: { kind: "item", stableId: "item-stable-1" },
    };
    render(
      <SdlcTooltipProvider>
        <SlideCell
          rows={[editableRow]}
          authorsById={authorsById}
          showStages={false}
          label="Current work"
          onRowActivate={onRowActivate}
        />
      </SdlcTooltipProvider>,
    );

    await user.click(screen.getByRole("button", { name: /expand full details for paused/i }));
    expect(onRowActivate).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /edit paused/i })).toBeInTheDocument();
  });

  it("uses Space to read an editable row without opening the editor", async () => {
    const user = userEvent.setup();
    const onRowActivate = vi.fn();
    const editableRow: GridRow = {
      ...ROW,
      editableRef: { kind: "item", stableId: "item-stable-1" },
    };
    render(
      <SdlcTooltipProvider>
        <SlideCell
          rows={[editableRow]}
          authorsById={authorsById}
          showStages={false}
          label="Current work"
          onRowActivate={onRowActivate}
        />
      </SdlcTooltipProvider>,
    );
    const disclosure = screen.getByRole("button", {
      name: /expand full details for paused/i,
    });
    await user.tab();
    expect(disclosure).toHaveFocus();
    await user.keyboard(" ");
    expect(disclosure).toHaveAttribute("aria-expanded", "true");
    expect(onRowActivate).not.toHaveBeenCalled();
  });

  it("keeps rows inert when the activation handler or editable ref is absent", () => {
    const onRowActivate = vi.fn();
    const editableRow: GridRow = {
      ...ROW,
      editableRef: { kind: "item", stableId: "item-stable-1" },
    };
    const { rerender } = render(
      <SdlcTooltipProvider>
        <SlideCell
          rows={[editableRow]}
          authorsById={authorsById}
          showStages={false}
          label="Current work"
        />
      </SdlcTooltipProvider>,
    );
    expect(screen.queryByRole("button", { name: /edit paused/i })).toBeNull();

    rerender(
      <SdlcTooltipProvider>
        <SlideCell
          rows={[ROW]}
          authorsById={authorsById}
          showStages={false}
          label="Current work"
          onRowActivate={onRowActivate}
        />
      </SdlcTooltipProvider>,
    );
    expect(screen.queryByRole("button", { name: /edit paused/i })).toBeNull();
    expect(onRowActivate).not.toHaveBeenCalled();
  });

  it("surfaces an unknown-author fallback badge instead of dropping the marker", () => {
    const orphanRow: GridRow = {
      ...ROW,
      id: "row-orphan",
      authorId: "author-not-in-roster",
    };
    render(
      <SdlcTooltipProvider>
        <SlideCell
          rows={[orphanRow]}
          authorsById={authorsById}
          showStages={false}
          label="Current work"
        />
      </SdlcTooltipProvider>,
    );

    const badge = screen.getByTestId("slide-author-badge");
    expect(badge).toHaveTextContent("?");
    expect(badge).toHaveTextContent("Unknown author");
  });

  it("exposes empty cell with role='img' and aria-label for AT (C5197)", () => {
    render(
      <SdlcTooltipProvider>
        <SlideCell rows={[]} authorsById={authorsById} showStages={false} label="Risks" />
      </SdlcTooltipProvider>,
    );

    const placeholder = screen.getByRole("img", { name: "No Risks" });
    expect(placeholder).toBeInTheDocument();
    expect(placeholder).toHaveAttribute("aria-label", "No Risks");
    expect(placeholder.querySelector(".max-sm\\:hidden")).toHaveAttribute("aria-hidden", "true");
    expect(placeholder.querySelector(".sm\\:hidden")).toHaveAttribute("aria-hidden", "true");
  });

  it.each(["Current work", "Next focus", "Risks", "Decisions"])(
    "keeps %s prose in the left lane and persistent marks in the right rail",
    (label) => {
      render(
        <SdlcTooltipProvider>
          <SlideCell
            rows={[
              {
                ...ROW,
                tone: "completed",
                stageNames: ["Analysis", "Development", "Testing"],
              },
            ]}
            authorsById={authorsById}
            showStages
            label={label}
          />
        </SdlcTooltipProvider>,
      );

      const content = screen.getByTestId("slide-row-content");
      const metadata = screen.getByTestId("slide-row-metadata");
      const top = within(metadata).getByTestId("slide-row-metadata-top");
      const bottom = within(metadata).getByTestId("slide-row-metadata-bottom");

      expect(content).toHaveTextContent(ROW.text);
      expect(within(content).queryByTestId("slide-author-badge")).toBeNull();
      expect(within(top).queryByRole("button")).toBeNull();
      expect(within(top).getByTestId("slide-author-badge")).toHaveTextContent(AUTHOR.initials);
      const stages = within(bottom).getByTestId("slide-stage-watermarks");
      expect(stages).toBeVisible();
      expect(stages.querySelectorAll("svg")).toHaveLength(3);
      expect(within(bottom).queryByTestId("slide-tone-mark")).toBeNull();
    },
  );

  it("shows the record author on every row in a repeated series", () => {
    render(
      <SdlcTooltipProvider>
        <SlideCell
          rows={[ROW, { ...ROW, id: "row-2", text: "A second row by the same author" }]}
          authorsById={authorsById}
          showStages={false}
          label="Current work"
        />
      </SdlcTooltipProvider>,
    );

    expect(screen.getAllByTestId("slide-author-badge")).toHaveLength(2);
  });

  it("shows a visible status glyph per row and keeps paused distinct from in-progress", () => {
    render(
      <SdlcTooltipProvider>
        <SlideCell
          rows={[
            { ...ROW, id: "paused-row", tone: "paused" },
            {
              ...ROW,
              id: "progress-row",
              text: "Second row",
              tone: "neutral",
              hoverLabel: "In progress",
            },
          ]}
          authorsById={authorsById}
          showStages={false}
          label="Current work"
        />
      </SdlcTooltipProvider>,
    );

    expect(screen.getByTestId("slide-row-status-paused")).toBeInTheDocument();
    expect(screen.getByTestId("slide-row-status-neutral")).toBeInTheDocument();
    const items = screen.getAllByRole("listitem");
    const paused = expectDefined(items[0]);
    const inProgress = expectDefined(items[1]);
    expect(paused).toHaveClass("border-dotted");
    expect(inProgress).toHaveClass("border-dashed");
    expect(within(paused).getByText("Paused")).toHaveClass("sr-only");
    expect(within(inProgress).getByText("In progress")).toHaveClass("sr-only");
  });

  it("keeps decision prose unclipped at rest while current work keeps its clamp", () => {
    const decisionRow: GridRow = {
      ...ROW,
      id: "decision-1",
      tone: "note",
      hoverLabel: "Decision",
      text: "A long decision that must stay fully readable on the slide",
    };
    render(
      <SdlcTooltipProvider>
        <SlideCell
          rows={[
            decisionRow,
            { ...ROW, id: "current-1", tone: "neutral", text: "Clamped current item" },
          ]}
          authorsById={authorsById}
          showStages={false}
          label="Decisions"
        />
      </SdlcTooltipProvider>,
    );

    expect(screen.getByText(decisionRow.text)).not.toHaveClass("line-clamp-4");
    expect(screen.getByText(decisionRow.text)).not.toHaveClass("md:line-clamp-2");
    expect(screen.getByText("Clamped current item")).toHaveClass("line-clamp-4", "md:line-clamp-2");
  });

  it("keeps every record on paper and unclipped there", () => {
    render(
      <SdlcTooltipProvider>
        <SlideCell rows={[ROW]} authorsById={authorsById} showStages={false} label="Current work" />
      </SdlcTooltipProvider>,
    );

    const record = screen.getByText(ROW.text);
    expect(record.dataset.printContent).toBe("true");
    expect(record).toHaveClass("print:line-clamp-none");
  });

  it("lists the row stages in its expanded details", async () => {
    const user = userEvent.setup();
    render(
      <SdlcTooltipProvider>
        <SlideCell
          rows={[
            {
              ...ROW,
              id: "staged-row",
              tone: "at-risk",
              hoverLabel: "At risk",
              stageNames: ["Development", "Support"],
            },
          ]}
          authorsById={authorsById}
          showStages
          label="Risks"
        />
      </SdlcTooltipProvider>,
    );

    await user.click(screen.getByRole("button", { name: /expand full details for at risk/i }));
    expect(screen.getByTestId("slide-row-details-stages")).toHaveTextContent(
      "Stages: Development, Support",
    );
  });
});

describe("SlidePriorityStrip rank badge", () => {
  const grid: SlideGridModel = {
    authors: [AUTHOR],
    showOwnerMarks: true,
    worstStatus: "green",
    counters: { current: 0, risks: 0, priorities: 1 },
    onTrack: { on: 1, total: 1 },
    priorityStrip: [
      {
        id: "prio-1",
        productId: "product-1",
        rank: 2,
        text: "Ship the export",
        productName: "Portal",
        authorId: AUTHOR.id,
      },
    ],
    products: [],
  };

  it("wears the author's identity color with dark foreground text", () => {
    render(<SlidePriorityStrip grid={grid} authorsById={authorsById} />);
    const badge = screen.getByTestId("slide-priority-rank-badge");
    expect(badge).toHaveTextContent("P2");
    expect(screen.getByTestId("slide-priority-author-name")).toHaveTextContent("Вадим И.");
    expect(badge).toHaveStyle({ background: "var(--slide-author-2)" });
    expect(badge.className).toContain("text-[var(--color-foreground)]");
    expect(badge.className).not.toContain("text-white");
    const card = expectDefined(badge.closest("div.rounded-md"));
    expect(card).toHaveClass("bg-[var(--color-surface-muted)]");
    expect(card).not.toHaveClass("bg-[var(--color-chip-at-risk-bg)]");
  });

  it("omits the repeated product name when the slide names one product", () => {
    render(<SlidePriorityStrip grid={grid} authorsById={authorsById} hideProductName />);

    expect(screen.queryByText("Portal")).not.toBeInTheDocument();
    expect(screen.getByTestId("slide-priority-rank-badge")).toHaveTextContent("P2");
    expect(screen.getByTestId("slide-priority-author-name")).toHaveTextContent("Вадим И.");
  });
});

// a tooltip belongs to its anchor; the provider keeps it
// until hide/scroll/resize, and an unmounted anchor never fires mouseleave.
describe("hovered anchor lifetime", () => {
  function renderDeck(rows: readonly GridRow[], withBadge: boolean) {
    return (
      <SdlcTooltipProvider>
        <SlideCell rows={rows} authorsById={authorsById} showStages={false} label="Next focus" />
        {withBadge ? <AuthorBadge author={AUTHOR} /> : null}
      </SdlcTooltipProvider>
    );
  }

  it("keeps a row free of tooltips when it is hovered or removed", async () => {
    vi.useFakeTimers();
    const { rerender } = render(renderDeck([ROW], false));
    fireEvent.pointerMove(screen.getByTestId("slide-row-content"), { pointerType: "mouse" });
    await flushTooltipTimer();
    expect(screen.queryByRole("tooltip")).toBeNull();

    rerender(renderDeck([], false));
    await flushTooltipTimer();
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("keeps a row's author tooltip when an unrelated badge unmounts", async () => {
    const { rerender } = render(renderDeck([ROW], true));
    const row = expectDefined(screen.getAllByRole("listitem")[0]);
    fireEvent.pointerMove(within(row).getByTestId("slide-author-badge"), {
      pointerType: "mouse",
    });
    expect(await screen.findByRole("tooltip")).toBeInTheDocument();

    rerender(renderDeck([ROW], false));

    expect(screen.getByRole("tooltip")).toBeInTheDocument();
  });
});
