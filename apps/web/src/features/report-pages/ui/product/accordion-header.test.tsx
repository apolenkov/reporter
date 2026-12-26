import { fireEvent, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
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

describe("AccordionHeader before the page script", () => {
  it("cannot be pressed yet and reads at full strength", () => {
    const host = document.createElement("div");
    host.innerHTML = renderToString(
      <AccordionHeader
        report={makeReport()}
        expanded={false}
        onToggle={vi.fn()}
        toggleId="test-toggle-id"
        panelId="test-panel-id"
      />,
    );
    const button = host.querySelector("button");
    expect(button).toBeDisabled();
    expect(button).toHaveClass("disabled:opacity-100");
    expect(button).not.toHaveClass("disabled:opacity-(--opacity-disabled)");
  });
});

describe("AccordionHeader button content phrasing conformance (C5025)", () => {
  it("says there is no outcome for a product with only a plan", () => {
    render(
      <AccordionHeader
        report={makeReport({ nextWeek: [makeItem({ id: "i1", text: "Start the pilot" })] })}
        expanded={false}
        onToggle={vi.fn()}
        toggleId="test-toggle-id"
        panelId="test-panel-id"
      />,
    );

    expect(screen.getByRole("button")).toHaveTextContent("No outcome this week");
  });

  it("renders button without any div descendants for a product", () => {
    const report = makeReport();
    const onToggle = vi.fn();

    render(
      <AccordionHeader
        report={report}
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

  it("pairs the status word with a distinct status icon", () => {
    render(
      <AccordionHeader
        report={makeReport({ status: "at-risk", statusLabel: "At Risk" })}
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

  it("reads status, name, essence, draft note and leads in that order", () => {
    render(
      <AccordionHeader
        report={compactReport}
        draftNote="from a draft"
        expanded={false}
        onToggle={vi.fn()}
        toggleId="test-toggle-id"
        panelId="test-panel-id"
      />,
    );

    const button = screen.getByRole("button", { name: /Platform Architecture/ });
    const order = ["status", "title", "essence", "note", "leads"].map((name) => part(button, name));
    for (const [index, node] of order.slice(1).entries()) {
      expect(order[index]?.compareDocumentPosition(node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    }
    expect(part(button, "essence")).toHaveTextContent("Release is blocked by the audit");
    // With a note the line runs on: clamping it could cut the note off.
    expect(part(button, "summary")).not.toHaveClass("line-clamp-2");
    // The dot is glued to the word before it, so no line starts with one.
    expect(part(button, "note").textContent).toBe("\u00A0· from a draft");
    expect(button.querySelectorAll("div")).toHaveLength(0);
  });

  it("wraps a long unbroken name without pushing the lead out of the row", () => {
    const longName =
      "PlatformArchitectureAndDeliveryCoordinationForEnterpriseCustomersIn2026ReleaseTrain";
    render(
      <AccordionHeader
        report={makeReport({ name: longName, leads: "Ada Lovelace" })}
        expanded={false}
        onToggle={vi.fn()}
        toggleId="test-toggle-id"
        panelId="test-panel-id"
      />,
    );

    const button = screen.getByRole("button");
    const name = screen.getByText(longName);
    expect(name).toHaveClass("whole-word");
    expect(part(button, "title")).toHaveClass("[overflow-wrap:anywhere]");
    expect(part(button, "title")).toHaveClass("min-w-0");
    expect(part(button, "leads")).toHaveTextContent("Ada Lovelace");
    expect(part(button, "leads")).toHaveClass("min-w-0", "md:text-right");
    expect(button).toHaveTextContent("On track");
  });

  it("counts the leads beyond two and still reads every name out", () => {
    render(
      <AccordionHeader
        report={makeReport({ leads: "Ada L. · Grace H. · Alan T. · Edsger D." })}
        expanded={false}
        onToggle={vi.fn()}
        toggleId="test-toggle-id"
        panelId="test-panel-id"
      />,
    );

    const leads = part(screen.getByRole("button"), "leads");
    expect(within(leads).getByText("Ada L., Grace H. and 2 more")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(within(leads).getByText("Ada L., Grace H., Alan T., Edsger D.")).toHaveClass("sr-only");
  });
});
