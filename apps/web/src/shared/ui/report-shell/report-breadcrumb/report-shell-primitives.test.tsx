import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { reportSectionReadModelSchema } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { DecisionCard } from "../../../../features/period/ui/decision-card";
import { mapLeadDecisions } from "../../../../features/report-sections/model/item-status/lead-form-decisions";
import { makeReportSectionFixture } from "../../../../test-utils/report-section-fixtures";
import { AccordionSection } from "../accordion-section";
import { ArchiveToggle } from "../archive-toggle";
import { MetaRow } from "../meta-row";
import { ViewModeToggle } from "../segmented-toggle/view-mode-toggle";

// ViewModeToggle ----------------------------------------------------------------

describe("ViewModeToggle", () => {
  it("renders Edit link with correct href", () => {
    render(
      <ViewModeToggle
        editHref="/reporter/report/abc"
        slidesHref="/reporter/report/abc?mode=slides"
      />,
    );
    const edit = screen.getByRole("link", { name: /edit/i });
    expect(edit).toHaveAttribute("href", "/reporter/report/abc");
  });

  it("renders Slides link with correct href", () => {
    render(
      <ViewModeToggle
        editHref="/reporter/report/abc"
        slidesHref="/reporter/report/abc?mode=slides"
      />,
    );
    const slides = screen.getByRole("link", { name: /slides/i });
    expect(slides).toHaveAttribute("href", "/reporter/report/abc?mode=slides");
  });

  it("adds an Overview segment only when an overview href is provided", () => {
    const { rerender } = render(
      <ViewModeToggle
        mode="overview"
        overviewHref="/reporter/report/abc"
        editHref="/reporter/report/abc?mode=edit"
        slidesHref="/reporter/report/abc?mode=slides"
      />,
    );

    expect(screen.getByRole("link", { name: "Overview" })).toHaveAttribute(
      "href",
      "/reporter/report/abc",
    );

    rerender(
      <ViewModeToggle editHref="/head/report/abc" slidesHref="/head/report/abc?mode=slides" />,
    );
    expect(screen.queryByRole("link", { name: "Overview" })).toBeNull();
  });

  it("shows mode labels only at desktop when requested", () => {
    render(
      <ViewModeToggle
        editHref="/head/report/abc"
        slidesHref="/head/report/abc?mode=slides"
        desktopLabels
      />,
    );

    expect(screen.getByText("Edit")).toHaveClass("sr-only", "lg:not-sr-only");
    expect(screen.getByText("Slides")).toHaveClass("sr-only", "lg:not-sr-only");
  });
});

// ArchiveToggle -----------------------------------------------------------------

describe("ArchiveToggle", () => {
  it("renders as a switch with aria-checked=false when unchecked", () => {
    render(<ArchiveToggle checked={false} onChange={vi.fn()} />);
    const btn = screen.getByRole("switch");
    expect(btn).toHaveAttribute("aria-checked", "false");
  });

  it("renders aria-checked=true when checked", () => {
    render(<ArchiveToggle checked={true} onChange={vi.fn()} />);
    expect(screen.getByRole("switch")).toHaveAttribute("aria-checked", "true");
  });

  it("calls onChange with toggled value on click", () => {
    const onChange = vi.fn();
    render(<ArchiveToggle checked={false} onChange={onChange} />);
    fireEvent.click(screen.getByRole("switch"));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("calls onChange with false when checked and clicked", () => {
    const onChange = vi.fn();
    render(<ArchiveToggle checked={true} onChange={onChange} />);
    fireEvent.click(screen.getByRole("switch"));
    expect(onChange).toHaveBeenCalledWith(false);
  });
});

// MetaRow -----------------------------------------------------------------------

describe("MetaRow", () => {
  it("renders author name", () => {
    render(<MetaRow authorName="Alice" stageTags={[]} />);
    expect(screen.getByText("Alice")).toBeInTheDocument();
  });

  it("renders no stage chip when stageTags is empty", () => {
    render(<MetaRow authorName="Alice" stageTags={[]} />);
    expect(screen.queryByText("All stages")).not.toBeInTheDocument();
  });

  it("renders individual stage chips", () => {
    render(<MetaRow authorName="Alice" stageTags={["Planning", "Dev"]} />);
    expect(screen.getByText("Planning")).toBeInTheDocument();
    expect(screen.getByText("Dev")).toBeInTheDocument();
  });

  it("preserves repeated admitted decision stages without duplicate-key diagnostics", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const section = makeReportSectionFixture({
      decisions: [
        {
          id: "10000000-0000-4000-8000-000000000030",
          productId: "10000000-0000-4000-8000-000000000004",
          text: "Review the release",
          owner: "Test Lead",
          impact: "Release readiness",
          stageNames: ["Planning", "Planning", "Design"],
        },
      ],
    });
    const card = (stageNames: readonly string[]) => {
      const admitted = reportSectionReadModelSchema.parse({
        ...section,
        decisions: section.decisions.map((decision) => ({
          ...decision,
          stageNames,
        })),
      });
      const decision = mapLeadDecisions(admitted)[0];
      if (!decision) throw new Error("Admitted decision is missing");
      return (
        <DecisionCard
          decision={decision}
          readOnly
          publishedLocked={false}
          onEdit={vi.fn()}
          onDelete={vi.fn()}
        />
      );
    };
    const { rerender } = render(card(["Planning", "Planning", "Design"]));
    expect(screen.getAllByText("Planning")).toHaveLength(2);
    expect(screen.getAllByText("Design")).toHaveLength(1);
    expect(
      error.mock.calls.filter(([message]) => String(message).includes("same key")),
    ).toHaveLength(0);

    rerender(card(["Design", "Planning", "Planning", "Planning"]));
    expect(screen.getAllByText("Planning")).toHaveLength(3);
    expect(screen.getAllByText("Design")).toHaveLength(1);
    expect(
      error.mock.calls.filter(([message]) => String(message).includes("same key")),
    ).toHaveLength(0);
  });

  it("renders empty string when authorName is null", () => {
    const { container } = render(<MetaRow authorName={null} stageTags={[]} />);
    const span = container.querySelector("span.truncate");
    expect(span?.textContent).toBe("");
  });

  it("applies custom className", () => {
    const { container } = render(<MetaRow authorName="A" stageTags={[]} className="pt-1" />);
    expect(container.firstChild).toHaveClass("pt-1");
  });
});

// AccordionSection --------------------------------------------------------------

describe("AccordionSection", () => {
  it("renders title and children", () => {
    render(
      <AccordionSection icon={null} title="Risks">
        <p>Content here</p>
      </AccordionSection>,
    );
    expect(screen.getByText("Risks")).toBeInTheDocument();
    expect(screen.getByText("Content here")).toBeInTheDocument();
  });

  it("is expanded by default", () => {
    render(
      <AccordionSection icon={null} title="Risks">
        Content
      </AccordionSection>,
    );
    const btn = screen.getByRole("button", { name: /risks/i });
    expect(btn).toHaveAttribute("aria-expanded", "true");
  });

  it("marks its trigger and panel for browser printing", () => {
    render(
      <AccordionSection icon={null} title="Risks" defaultOpen={false}>
        Content
      </AccordionSection>,
    );
    const btn = screen.getByRole("button", { name: /risks/i });
    const panelId = btn.getAttribute("aria-controls") ?? "";
    expect(btn).toHaveAttribute("data-print-content", "true");
    expect(document.getElementById(panelId)).toHaveAttribute("data-print-expand", "true");
  });

  it("collapses on click and re-expands on second click", () => {
    render(
      <AccordionSection icon={null} title="Risks">
        Content
      </AccordionSection>,
    );
    const btn = screen.getByRole("button", { name: /risks/i });
    fireEvent.click(btn);
    expect(btn).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(btn);
    expect(btn).toHaveAttribute("aria-expanded", "true");
  });

  it("renders badge when provided", () => {
    render(
      <AccordionSection icon={null} title="Items" badge="3">
        Content
      </AccordionSection>,
    );
    expect(screen.getByText("3")).toBeInTheDocument();
  });

  it("mirrors groupExpanded into local state when it changes", () => {
    const { rerender } = render(
      <AccordionSection icon={null} title="T" groupExpanded={true}>
        Content
      </AccordionSection>,
    );
    const btn = screen.getByRole("button", { name: /^t$/i });
    expect(btn).toHaveAttribute("aria-expanded", "true");

    rerender(
      <AccordionSection icon={null} title="T" groupExpanded={false}>
        Content
      </AccordionSection>,
    );
    expect(btn).toHaveAttribute("aria-expanded", "false");
  });

  it("ChevronDown SVG inside primary toggle button has aria-hidden='true' (no actions)", () => {
    const { container } = render(
      <AccordionSection icon={null} title="Risks">
        Content
      </AccordionSection>,
    );
    const svg = container.querySelector("button svg");
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute("aria-hidden", "true");
  });

  it("primary toggle button has role=button and aria-expanded reflecting state", () => {
    render(
      <AccordionSection icon={null} title="Items" defaultOpen={false}>
        Content
      </AccordionSection>,
    );
    const btn = screen.getByRole("button", { name: /items/i });
    expect(btn).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(btn);
    expect(btn).toHaveAttribute("aria-expanded", "true");
  });

  it("secondary chevron button has aria-expanded, aria-label, and ChevronDown with aria-hidden when actions provided", () => {
    render(
      <AccordionSection icon={null} title="Tasks" actions={<button type="button">Action</button>}>
        Content
      </AccordionSection>,
    );
    const chevronBtn = screen.getByRole("button", {
      name: /expand tasks|collapse tasks/i,
    });
    expect(chevronBtn).toHaveAttribute("aria-expanded");
    expect(chevronBtn).toHaveAttribute("aria-label");
    const svg = chevronBtn.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute("aria-hidden", "true");
  });

  it("main toggle button exposes aria-expanded for screen readers and SVG is hidden from a11y tree", () => {
    render(
      <AccordionSection icon={null} title="Decisions" defaultOpen={true}>
        Content
      </AccordionSection>,
    );
    const btn = screen.getByRole("button", { name: /decisions/i });
    expect(btn).toHaveAttribute("aria-expanded", "true");
    // SVG must not be announced (aria-hidden suppresses it from AT)
    const svg = btn.querySelector("svg");
    expect(svg).toHaveAttribute("aria-hidden", "true");
  });

  it("secondary chevron button aria-label reflects Expand/Collapse + title for screen readers", () => {
    const { rerender } = render(
      <AccordionSection icon={null} title="Blockers" defaultOpen={true} actions={<span>act</span>}>
        Content
      </AccordionSection>,
    );
    const chevronBtn = screen.getByRole("button", {
      name: /collapse blockers/i,
    });
    expect(chevronBtn).toHaveAttribute("aria-label", "Collapse Blockers");

    fireEvent.click(chevronBtn);
    expect(chevronBtn).toHaveAttribute("aria-label", "Expand Blockers");

    rerender(
      <AccordionSection icon={null} title="Blockers" defaultOpen={false} actions={<span>act</span>}>
        Content
      </AccordionSection>,
    );
    expect(screen.getByRole("button", { name: /expand blockers/i })).toHaveAttribute(
      "aria-label",
      "Expand Blockers",
    );
  });
});

// MetaRow accessibility --------------------------------------------------------

describe("MetaRow a11y", () => {
  it("root container div has role='group'", () => {
    render(<MetaRow authorName="Alice" stageTags={[]} />);
    expect(screen.getByRole("group")).toBeInTheDocument();
  });

  it("root container has aria-label matching ariaLabel prop", () => {
    render(<MetaRow authorName="Alice" stageTags={[]} ariaLabel="Section meta" />);
    const group = screen.getByRole("group");
    expect(group).toHaveAttribute("aria-label", "Section meta");
  });

  it("div is accessible via getByRole('group', { name }) when ariaLabel given", () => {
    render(<MetaRow authorName="Bob" stageTags={["S1"]} ariaLabel="Items section meta" />);
    expect(screen.getByRole("group", { name: "Items section meta" })).toBeInTheDocument();
  });

  it("group role container receives aria-label when ariaLabel prop is provided", () => {
    const { container } = render(<MetaRow authorName="X" stageTags={[]} ariaLabel="My label" />);
    expect(container.firstChild).toHaveAttribute("role", "group");
    expect(container.firstChild).toHaveAttribute("aria-label", "My label");
  });

  it("foreign indicator span has role='img' when foreign=true and authorName truthy", () => {
    render(<MetaRow authorName="Alice" stageTags={[]} foreign={true} />);
    expect(screen.getByRole("img")).toBeInTheDocument();
  });

  it("foreign indicator span has aria-label='Read-only — responsible: another reporter'", () => {
    render(<MetaRow authorName="Alice" stageTags={[]} foreign={true} />);
    expect(screen.getByRole("img")).toHaveAttribute(
      "aria-label",
      "Read-only — responsible: another reporter",
    );
  });

  it("explains the foreign read-only lock on focus", async () => {
    const user = userEvent.setup();
    render(<MetaRow authorName="Alice" stageTags={[]} foreign={true} />);
    const lock = screen.getByRole("img");
    await user.tab();
    expect(lock).toHaveFocus();
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Read-only — responsible: another reporter",
    );
  });

  it("foreign indicator absent when foreign=false", () => {
    render(<MetaRow authorName="Alice" stageTags={[]} foreign={false} />);
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("foreign indicator absent when authorName is null even with foreign=true", () => {
    render(<MetaRow authorName={null} stageTags={[]} foreign={true} />);
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("foreign indicator absent when authorName is undefined even with foreign=true", () => {
    render(<MetaRow authorName={undefined} stageTags={[]} foreign={true} />);
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("group role container has no aria-label when ariaLabel prop is undefined", () => {
    const { container } = render(<MetaRow authorName="Y" stageTags={[]} />);
    expect(container.firstChild).toHaveAttribute("role", "group");
    expect(container.firstChild).not.toHaveAttribute("aria-label");
  });
});
