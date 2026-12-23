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
