// @vitest-environment jsdom
// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ActivityStatusStrip } from "./activity-status-strip";
import {
  ACTIVITY_ID_A,
  ACTIVITY_ID_B,
  sectionWithActivities,
} from "./activity-status-strip.test-support";

describe("ActivityStatusStrip — 1", () => {
  it("renders one row per (activity, author) with the status label", () => {
    const sections = [
      sectionWithActivities({
        authorName: "Ильин Василий Петрович",
        activities: [
          {
            activityId: ACTIVITY_ID_A,
            activityName: "Jira triage duty",
            status: "green",
            note: "Blocked on vendor",
            linkedProducts: [],
            derivedStatus: "red",
          },
        ],
      }),
      sectionWithActivities({
        reportSectionId: "99999999-9999-4999-8999-999999999999",
        authorId: "88888888-8888-4888-8888-888888888888",
        authorName: "Каштанова Мария Александровна",
        activities: [
          {
            activityId: ACTIVITY_ID_A,
            activityName: "Jira triage duty",
            status: "green",
            note: "Awaiting the next rota",
            linkedProducts: [],
            derivedStatus: null,
          },
        ],
      }),
    ];

    render(<ActivityStatusStrip sections={sections} />);

    // The same activity appears once per reporting author — independent rows.
    expect(screen.getAllByText("Jira triage duty")).toHaveLength(2);
    expect(screen.getByText("Blocked")).toBeInTheDocument();
    expect(screen.getByText("On track")).toBeInTheDocument();
    expect(screen.getByText("Ильин В.П.")).toBeInTheDocument();
    expect(screen.getByText("Каштанова М.А.")).toBeInTheDocument();
    expect(screen.queryByText("Ильин Василий Петрович")).toBeNull();
    expect(screen.getByText("Blocked on vendor")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Activities" })).toBeInTheDocument();
    const statusIcons = document.querySelectorAll('[data-status-icon="true"]');
    expect(statusIcons).toHaveLength(2);
    expect(statusIcons[0]).toHaveAttribute("aria-hidden", "true");
    expect(statusIcons[0]?.className).toContain("text-[var(--color-");
  });
});
describe("ActivityStatusStrip — 2", () => {
  it("renders linked products and records only on their sorted activity-author card", () => {
    const sections = [
      sectionWithActivities({
        authorName: "Lead B",
        activities: [
          {
            activityId: ACTIVITY_ID_B,
            activityName: "Zulu duty",
            status: "green",
            linkedProducts: [],
            derivedStatus: null,
          },
          {
            activityId: ACTIVITY_ID_A,
            activityName: "Alpha duty",
            status: "green",
            linkedProducts: [],
            derivedStatus: null,
          },
        ],
        items: [
          {
            id: "11111111-1111-4111-8111-111111111112",
            activityId: ACTIVITY_ID_B,
            type: "next",
            text: "Lead B next item",
            tag: "delivery",
            workflowStatus: "planned",
            carriedOver: false,
          },
        ],
        risks: [],
        decisions: [],
      }),
      sectionWithActivities({
        reportSectionId: "99999999-9999-4999-8999-999999999999",
        authorId: "88888888-8888-4888-8888-888888888888",
        authorName: "Lead A",
        activities: [
          {
            activityId: ACTIVITY_ID_A,
            activityName: "Alpha duty",
            status: "yellow",
            linkedProducts: [
              {
                productId: "77777777-7777-4777-8777-777777777777",
                productName: "Payments",
              },
            ],
            derivedStatus: null,
          },
        ],
        items: [
          {
            id: "11111111-1111-4111-8111-111111111113",
            activityId: ACTIVITY_ID_A,
            type: "current",
            text: "Lead A current item",
            tag: "delivery",
            workflowStatus: "in_progress",
            carriedOver: false,
          },
          {
            id: "11111111-1111-4111-8111-111111111114",
            projectId: "77777777-7777-4777-8777-777777777777",
            type: "current",
            text: "Product-only item",
            tag: "delivery",
            workflowStatus: "in_progress",
            carriedOver: false,
          },
        ],
        risks: [
          {
            id: "22222222-2222-4222-8222-222222222221",
            activityId: ACTIVITY_ID_A,
            risk: "Lead A blocker",
            impact: "Delivery delay",
            mitigation: "Escalate",
            severity: "blocked",
            stageNames: [],
          },
        ],
        decisions: [
          {
            id: "33333333-3333-4333-8333-333333333331",
            activityId: ACTIVITY_ID_A,
            text: "Lead A decision",
            owner: "Lead A",
            impact: "Unblocks delivery",
            stageNames: [],
          },
        ],
      }),
    ];

    render(<ActivityStatusStrip sections={sections} />);

    expect(screen.queryByText("Lead A current item")).toBeNull();
    for (const button of screen.getAllByRole("button", { name: /details for/ }))
      fireEvent.click(button);
    const strip = screen.getByTestId("activity-status-strip");
    const eventCards = Array.from(strip.querySelector(":scope > ul")?.children ?? []);
    expect(eventCards.map((card) => card.textContent)).toEqual([
      expect.stringContaining("Alpha dutyAt riskLead A.Products: Payments"),
      expect.stringContaining("Zulu dutyOn trackLead B."),
    ]);
    expect(screen.getByRole("button", { name: "No events: 1" })).toBeInTheDocument();
    expect(eventCards[0]).toHaveTextContent("Lead A current item");
    expect(eventCards[0]).toHaveTextContent("Lead A blocker");
    expect(eventCards[0]).toHaveTextContent("DecisionsLead A decision");
    expect(eventCards[0]).not.toHaveTextContent("Product-only item");
    expect(eventCards[1]).toHaveTextContent("Lead B next item");
    expect(eventCards[1]).not.toHaveTextContent("Lead A current item");

    const quietToggle = screen.getByRole("button", { name: "No events: 1" });
    expect(quietToggle).toHaveAttribute("aria-expanded", "false");
    expect(quietToggle.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    fireEvent.click(quietToggle);
    expect(quietToggle).toHaveAttribute("aria-expanded", "true");
    const quietGroup = quietToggle.parentElement?.querySelector("ul");
    const quietCard = quietGroup?.querySelector("li");
    expect(quietCard).toHaveTextContent("Alpha dutyOn trackLead B.");
    expect(quietCard).not.toHaveTextContent("Lead A current item");
  });
});

describe("ActivityStatusStrip — 3", () => {
  it("sorts activities by severity before name", () => {
    const sections = [
      sectionWithActivities({
        authorName: "Lead One",
        activities: [
          {
            activityId: ACTIVITY_ID_A,
            activityName: "Calm duty",
            status: "green",
            note: "Stable week",
            linkedProducts: [],
            derivedStatus: null,
          },
          {
            activityId: ACTIVITY_ID_B,
            activityName: "Blocked duty",
            status: "green",
            note: "Vendor is down",
            linkedProducts: [],
            derivedStatus: "red",
          },
          {
            activityId: "77777777-7777-4777-8777-777777777771",
            activityName: "Risky duty",
            status: "yellow",
            note: "Capacity is tight",
            linkedProducts: [],
            derivedStatus: null,
          },
        ],
      }),
    ];

    render(<ActivityStatusStrip sections={sections} />);

    const strip = screen.getByTestId("activity-status-strip");
    const cards = Array.from(strip.querySelector(":scope > ul")?.children ?? []);
    expect(cards.map((card) => card.textContent)).toEqual([
      expect.stringContaining("Blocked duty"),
      expect.stringContaining("Risky duty"),
      expect.stringContaining("Calm duty"),
    ]);
  });
});

function directionPart(card: Element, name: string): HTMLElement {
  const node = card.querySelector<HTMLElement>(`[data-part="${CSS.escape(name)}"]`);
  if (!node) throw new Error(`Missing direction part ${name}`);
  return node;
}

describe("ActivityStatusStrip — compact compiled report card", () => {
  const directionSection = sectionWithActivities({
    authorName: "Каштанова Мария Александровна",
    activities: [
      {
        activityId: ACTIVITY_ID_A,
        activityName: "Incident duty",
        status: "yellow",
        note: "Capacity is tight",
        linkedProducts: [{ productId: "p1", productName: "Payments" }],
        derivedStatus: null,
      },
    ],
    items: [
      {
        id: "11111111-1111-4111-8111-111111111113",
        activityId: ACTIVITY_ID_A,
        type: "current",
        text: "Lead A current item",
        tag: "delivery",
        workflowStatus: "in_progress",
        carriedOver: false,
      },
    ],
    risks: [],
    decisions: [],
  });

  it("keeps icon, name, status, lead and products in order, then the note and button", () => {
    render(<ActivityStatusStrip sections={[directionSection]} />);

    const card = screen.getByText("Incident duty").closest("li");
    if (!card) throw new Error("Missing direction card");
    const outer = card.firstElementChild;
    const title = directionPart(card, "direction-title");
    const meta = directionPart(card, "direction-meta");
    const note = directionPart(card, "direction-note");
    const button = screen.getByRole("button", { name: /details for/ });
    expect(outer).toHaveClass("grid");
    expect(outer?.firstElementChild).toHaveAttribute("aria-hidden", "true");
    expect(card).toHaveTextContent("Incident duty");
    expect(card).toHaveTextContent("At risk");
    expect(meta).toHaveTextContent("Каштанова М.А.");
    expect(meta).toHaveTextContent("Products: Payments");
    expect(note).toHaveTextContent("Capacity is tight");
    expect(button).toHaveTextContent("Current 1");
    expect(title.compareDocumentPosition(meta) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(meta.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(note.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("puts the lead and products right on the first desktop line and the button with the note", () => {
    render(<ActivityStatusStrip sections={[directionSection]} />);

    const card = screen.getByText("Incident duty").closest("li");
    if (!card) throw new Error("Missing direction card");
    const content = directionPart(card, "direction-title").parentElement;
    expect(card).toHaveClass("px-3", "py-2.5");
    expect(content).toHaveClass("grid", "md:grid-cols-[minmax(0,1fr)_fit-content(45%)]");
    expect(directionPart(card, "direction-title")).toHaveClass(
      "min-w-0",
      "md:col-start-1",
      "md:row-start-1",
    );
    expect(directionPart(card, "direction-meta")).toHaveClass(
      "min-w-0",
      "md:col-start-2",
      "md:row-start-1",
      "md:justify-self-end",
      "md:self-baseline",
    );
    expect(directionPart(card, "direction-note")).toHaveClass("md:col-start-1", "md:row-start-1");
    const secondLine = directionPart(card, "direction-note").parentElement;
    expect(secondLine).toHaveClass("grid", "md:grid-cols-[minmax(0,1fr)_fit-content(50%)]");
    const button = screen.getByRole("button", { name: /details for/ });
    expect(button.parentElement).toHaveClass("md:contents");
    expect(button).toHaveClass("md:col-start-2", "md:row-start-1", "md:justify-self-end");
    // Open records never share the button's narrow column.
    expect(button.nextElementSibling).toHaveClass("md:col-span-2", "md:row-start-2");
    expect(button).toHaveClass("min-h-[var(--touch-target-min)]");
    expect(button.className).toContain("focus-visible:ring-2");
  });

  it("keeps a direction without a note or records to one line without a button", () => {
    const bareSection = sectionWithActivities({
      activities: [
        {
          activityId: ACTIVITY_ID_A,
          activityName: "Bare duty",
          status: "yellow",
          linkedProducts: [],
          derivedStatus: null,
        },
      ],
      items: [],
      risks: [],
      decisions: [],
    });
    render(<ActivityStatusStrip sections={[bareSection]} />);

    const card = screen.getByText("Bare duty").closest("li");
    if (!card) throw new Error("Missing direction card");
    expect(card.querySelector('[data-part="direction-note"]')).toBeNull();
    expect(screen.queryByRole("button", { name: /details for/ })).toBeNull();
    expect(card).toHaveClass("px-3", "py-2.5");
    expect(directionPart(card, "direction-title")).toHaveTextContent("Bare duty");
    expect(directionPart(card, "direction-title")).toHaveTextContent("At risk");
    expect(directionPart(card, "direction-meta")).toHaveTextContent("Lead 1.");
  });

  it("wraps a long unbroken direction name and keeps the lead and products inside", () => {
    const longName =
      "IncidentCoordinationAndReleaseEngineeringDutyForEnterpriseCustomersIn2026Rotation";
    const longSection = sectionWithActivities({
      activities: [
        {
          activityId: ACTIVITY_ID_A,
          activityName: longName,
          status: "green",
          note: "Quiet week",
          linkedProducts: [{ productId: "p1", productName: "Payments" }],
          derivedStatus: null,
        },
      ],
    });
    render(<ActivityStatusStrip sections={[longSection]} />);

    const card = screen.getByText(longName).closest("li");
    if (!card) throw new Error("Missing direction card");
    expect(screen.getByText(longName)).toHaveClass(
      "min-w-0",
      "[overflow-wrap:anywhere]",
      "hyphens-auto",
    );
    expect(directionPart(card, "direction-title")).toHaveClass("min-w-0", "flex-wrap");
    expect(directionPart(card, "direction-meta")).toHaveClass("min-w-0", "max-w-full");
    expect(directionPart(card, "direction-meta")).toHaveTextContent("Products: Payments");
  });
});
