import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { WeeklyProductReport } from "../../../report-sections";
import { AccordionHeader } from "./accordion-header";
import { makeItem } from "./product-accordion.fixtures";

function makeReport(overrides?: Partial<WeeklyProductReport>): WeeklyProductReport {
  return {
    id: "prod-1",
    authorIds: ["author-1"],
    initials: "PA",
    name: "Platform Architecture",
    status: "on-track",
    statusLabel: "On track",
    leads: "Lead Engineer",
    currentWeek: [],
    nextWeek: [],
    risks: [],
    decisions: [],
    priorities: [],
    ...overrides,
  };
}

describe("AccordionHeader button content phrasing conformance (C5025)", () => {
  it("says there is no outcome for a product with only a plan", () => {
    render(
      <AccordionHeader
        report={makeReport({ nextWeek: [makeItem({ id: "i1", text: "Start the pilot" })] })}
        hasContent={true}
        expanded={false}
        onToggle={vi.fn()}
        toggleId="test-toggle-id"
        panelId="test-panel-id"
      />,
    );

    expect(screen.getByRole("button")).toHaveTextContent("No outcome this week");
  });

  it("renders button without any div descendants when hasContent is true", () => {
    const report = makeReport();
    const onToggle = vi.fn();

    render(
      <AccordionHeader
        report={report}
        hasContent={true}
        expanded={false}
        onToggle={onToggle}
        toggleId="test-toggle-id"
        panelId="test-panel-id"
      />,
    );

    const button = screen.getByRole("button", {
      name: /Platform Architecture/i,
    });
    expect(button).toBeDefined();

    // C5025: buttons must only contain phrasing content, zero div descendants
    const divDescendants = button.querySelectorAll("div");
    expect(divDescendants).toHaveLength(0);

    fireEvent.click(button);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("renders disabled button without any div descendants when hasContent is false", () => {
    const report = makeReport({ initials: "NP", name: "No Progress" });
    const onToggle = vi.fn();

    render(
      <AccordionHeader
        report={report}
        hasContent={false}
        expanded={false}
        onToggle={onToggle}
        toggleId="test-toggle-empty"
        panelId="test-panel-empty"
      />,
    );

    const button = screen.getByRole("button", {
      name: /No Progress/i,
    });
    expect(button).toBeDefined();
    expect(button).toBeDisabled();

    // C5025: buttons must only contain phrasing content, zero div descendants
    const divDescendants = button.querySelectorAll("div");
    expect(divDescendants).toHaveLength(0);
  });

  it("pairs the status word with a distinct status icon", () => {
    render(
      <AccordionHeader
        report={makeReport({ status: "at-risk", statusLabel: "At Risk" })}
        hasContent={true}
        expanded={false}
        onToggle={vi.fn()}
        toggleId="test-toggle-id"
        panelId="test-panel-id"
      />,
    );

    const button = screen.getByRole("button");
    expect(button).toHaveTextContent("At Risk");
    expect(button).toHaveAttribute("data-print-content", "true");
    expect(button.querySelector('[data-status-icon="true"]')).not.toBeNull();
  });

  it.each([
    ["red", "Blocked status without a blocker"],
    ["yellow", "At-risk status without a risk"],
  ] as const)("says beside the status that a %s mark has no risk", (unbackedMark, note) => {
    render(
      <AccordionHeader
        report={makeReport({ unbackedMark })}
        hasContent={true}
        expanded={false}
        onToggle={vi.fn()}
        toggleId="test-toggle-id"
        panelId="test-panel-id"
      />,
    );

    expect(screen.getByRole("button")).toHaveTextContent(`On track${note}`);
  });

  it("shows the blocker essence in the closed header", () => {
    render(
      <AccordionHeader
        report={makeReport({
          status: "blocked",
          statusLabel: "Blocked",
          risks: [
            {
              id: "r1",
              badge: "Product Alpha",
              stage: "",
              owner: "AL",
              severity: "blocked",
              text: "Release is blocked by the audit",
              problem: "Release is blocked by the audit",
              impact: "Delay",
              mitigation: "Escalate",
            },
          ],
        })}
        hasContent={true}
        expanded={false}
        onToggle={vi.fn()}
        toggleId="test-toggle-id"
        panelId="test-panel-id"
      />,
    );

    expect(screen.getByRole("button")).toHaveTextContent("Release is blocked by the audit");
  });

  it("does not repeat the essence in the open section or on paper", () => {
    const header = (expanded: boolean) => (
      <AccordionHeader
        report={makeReport({ currentWeek: [makeItem({ id: "i1", text: "Shipped the import" })] })}
        hasContent={true}
        expanded={expanded}
        onToggle={vi.fn()}
        toggleId="test-toggle-id"
        panelId="test-panel-id"
      />
    );
    const { rerender } = render(header(false));
    expect(screen.getByText("Shipped the import")).toHaveAttribute("data-print-hide", "true");

    rerender(header(true));
    expect(screen.queryByText("Shipped the import")).not.toBeInTheDocument();
  });

  it("says the reason is missing instead of repeating an escalation description", () => {
    render(
      <AccordionHeader
        report={makeReport({
          status: "blocked",
          statusLabel: "Blocked",
          needsAttention: "Project is flagged red.",
          needsAttentionSeverity: "blocked",
        })}
        hasContent={true}
        expanded={false}
        onToggle={vi.fn()}
        toggleId="test-toggle-id"
        panelId="test-panel-id"
      />,
    );

    const button = screen.getByRole("button");
    expect(button).toHaveTextContent("Reason not stated");
    expect(screen.getByText("Reason not stated")).not.toHaveAttribute("data-print-hide");
    expect(button).not.toHaveTextContent("Project is flagged red.");
  });
});

function part(button: HTMLElement, name: string): HTMLElement {
  const node = button.querySelector<HTMLElement>(`[data-part="${CSS.escape(name)}"]`);
  if (!node) throw new Error(`Missing header part ${name}`);
  return node;
}

describe("AccordionHeader — compact compiled report row", () => {
  const compactReport = makeReport({
    status: "blocked",
    statusLabel: "Blocked",
    leads: "Ada Lovelace",
    unbackedMark: "red",
    risks: [
      {
        id: "r1",
        badge: "Product Alpha",
        stage: "",
        owner: "AL",
        severity: "blocked",
        text: "Release is blocked by the audit",
        problem: "Release is blocked by the audit",
        impact: "Delay",
        mitigation: "Escalate",
      },
    ],
  });

  it("keeps every fact in the previous reading order with the note after the essence", () => {
    render(
      <AccordionHeader
        report={compactReport}
        hasContent={true}
        expanded={false}
        onToggle={vi.fn()}
        toggleId="test-toggle-id"
        panelId="test-panel-id"
      />,
    );

    const button = screen.getByRole("button", { name: /Platform Architecture/ });
    const title = part(button, "title");
    const essence = part(button, "essence");
    const note = part(button, "note");
    const leads = part(button, "leads");
    expect(button).toHaveTextContent("Platform Architecture");
    expect(button).toHaveTextContent("Blocked");
    expect(title).toHaveTextContent("Platform Architecture");
    expect(essence).toHaveTextContent("Release is blocked by the audit");
    expect(note).toHaveTextContent("Blocked status without a blocker");
    expect(leads).toHaveTextContent("Ada Lovelace");
    expect(title.compareDocumentPosition(essence) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(essence.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(note.compareDocumentPosition(leads) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(button.querySelectorAll("div")).toHaveLength(0);
  });

  it("uses the dense two-line desktop layout and stacks on phones", () => {
    render(
      <AccordionHeader
        report={compactReport}
        hasContent={true}
        expanded={false}
        onToggle={vi.fn()}
        toggleId="test-toggle-id"
        panelId="test-panel-id"
      />,
    );

    const button = screen.getByRole("button");
    expect(button).toHaveClass("px-4", "py-3", "max-md:min-h-[var(--touch-target-min)]");
    expect(button.className).toContain("focus-visible:ring-2");
    expect(part(button, "title")).toHaveClass(
      "order-1",
      "max-md:basis-full",
      "md:col-start-1",
      "md:row-start-1",
    );
    expect(part(button, "summary")).toHaveClass(
      "contents",
      "md:col-span-2",
      "md:row-start-2",
      "md:flex",
      "md:flex-wrap",
    );
    expect(part(button, "leads")).toHaveClass(
      "order-3",
      "md:col-start-2",
      "md:row-start-1",
      "md:justify-self-end",
    );
    expect(part(button, "essence")).toHaveClass("order-2", "max-md:basis-full");
    expect(part(button, "note")).toHaveClass("order-4");
  });

  it("cuts a long essence after two lines and leaves the lead at most 45 percent", () => {
    render(
      <AccordionHeader
        report={compactReport}
        hasContent={true}
        expanded={false}
        onToggle={vi.fn()}
        toggleId="test-toggle-id"
        panelId="test-panel-id"
      />,
    );

    const button = screen.getByRole("button");
    expect(part(button, "essence")).toHaveClass("line-clamp-2");
    expect(part(button, "title").parentElement).toHaveClass(
      "md:grid-cols-[minmax(0,1fr)_fit-content(45%)]",
    );
  });

  it("prints the name, the note and the lead one per line", () => {
    render(
      <AccordionHeader
        report={compactReport}
        hasContent={true}
        expanded={false}
        onToggle={vi.fn()}
        toggleId="test-toggle-id"
        panelId="test-panel-id"
      />,
    );

    const button = screen.getByRole("button");
    expect(part(button, "title").parentElement).toHaveClass("print:flex", "print:flex-col");
    expect(part(button, "summary")).toHaveClass("print:contents");
    expect(part(button, "note")).toHaveClass("print:order-2");
    expect(part(button, "leads")).toHaveClass("print:order-3");
  });

  it("wraps a long unbroken name without pushing the lead out of the row", () => {
    const longName =
      "PlatformArchitectureAndDeliveryCoordinationForEnterpriseCustomersIn2026ReleaseTrain";
    render(
      <AccordionHeader
        report={makeReport({ name: longName, leads: "Ada Lovelace" })}
        hasContent={true}
        expanded={false}
        onToggle={vi.fn()}
        toggleId="test-toggle-id"
        panelId="test-panel-id"
      />,
    );

    const button = screen.getByRole("button");
    const name = screen.getByText(longName);
    expect(name).toHaveClass("min-w-0", "[overflow-wrap:anywhere]", "hyphens-auto");
    expect(part(button, "title")).toHaveClass("min-w-0");
    expect(part(button, "leads")).toHaveTextContent("Ada Lovelace");
    expect(part(button, "leads")).toHaveClass("min-w-0", "md:justify-self-end");
    expect(button).toHaveTextContent("On track");
  });
});
