import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { weeklyReportReadModelSchema } from "@weeklyreport/shared";
import { afterEach, describe, expect, it, vi } from "vitest";

import { expectDefined } from "../../../../test-utils/expect-defined.js";
import {
  AUTHOR_ID_A,
  makeWeeklyReportData,
  PRODUCT_ID_A,
} from "../weekly/__tests__/weekly-report-page-harness";
import { WeeklyReportPage } from "../weekly/weekly-report-page";
import { renderWeeklyReportPage } from "../weekly/weekly-report-page-test-harness";
import { ProductAccordion } from "./product-accordion";
import {
  makeItem,
  makeReport,
  makeRisk,
  reportWithContent,
} from "./product-accordion.fixtures.js";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/head/report",
}));

describe("ProductAccordion — highlighted scroll motion", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each([
    { mediaPreference: "reduce", matchMediaMatches: true, behavior: "auto" },
    {
      mediaPreference: "no preference",
      matchMediaMatches: false,
      behavior: "smooth",
    },
    {
      mediaPreference: "unavailable",
      matchMediaMatches: undefined,
      behavior: "smooth",
    },
  ] as const)(
    "uses $behavior scrolling when matchMedia is $mediaPreference",
    ({ matchMediaMatches, behavior }) => {
      vi.useFakeTimers();
      vi.stubGlobal(
        "matchMedia",
        matchMediaMatches === undefined
          ? undefined
          : vi.fn().mockReturnValue({ matches: matchMediaMatches }),
      );
      const scrollIntoView = vi.fn();
      const report = makeReport({
        id: "scroll-target",
        currentWeek: [makeItem({ id: "c1" })],
      });

      const { container } = render(
        <ProductAccordion
          report={report}
          instanceRootId="report-lead-lead-2-product-scroll-target"
          highlighted
          scrollIntoViewOnHighlight
        />,
      );
      const root = container.querySelector<HTMLElement>(
        "#report-lead-lead-2-product-scroll-target",
      );
      if (!root) throw new Error("Product accordion root was not rendered");
      root.scrollIntoView = scrollIntoView;

      vi.runAllTimers();

      expect(scrollIntoView).toHaveBeenCalledWith({
        behavior,
        block: "start",
      });
    },
  );

  // The ring is gated on content, so an empty card cannot look selected;
  // scrolling to it would land the user on a card that shows no selection.
  it("does not scroll to a card that has no content to highlight", () => {
    vi.useFakeTimers();
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: false }));
    const scrollIntoView = vi.fn();
    const { container } = render(
      <ProductAccordion
        report={makeReport({ id: "empty-scroll-target" })}
        instanceRootId="report-product-empty-scroll-target"
        highlighted
        scrollIntoViewOnHighlight
      />,
    );
    const root = container.querySelector<HTMLElement>(
      "#report-product-empty-scroll-target",
    );
    if (!root) throw new Error("Product accordion root was not rendered");
    root.scrollIntoView = scrollIntoView;

    vi.runAllTimers();

    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("keeps a manual collapse until the next explicit navigation", () => {
    const { rerender } = render(
      <ProductAccordion
        report={reportWithContent}
        highlighted
        navigationEpoch={1}
      />,
    );
    const toggle = screen.getByRole("button", { name: /Product Alpha/ });
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    rerender(
      <ProductAccordion
        report={{ ...reportWithContent }}
        highlighted
        navigationEpoch={1}
      />,
    );
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    rerender(
      <ProductAccordion
        report={{ ...reportWithContent }}
        highlighted
        navigationEpoch={2}
      />,
    );
    expect(toggle).toHaveAttribute("aria-expanded", "true");
  });
});

// Escalation folds into Risks & Blockers as a leading row, not a separate banner.
describe("ProductAccordion — escalation folds into Risks", () => {
  const DUP_TEXT = "Auth refactor blocked: waiting on IdP access";

  it("suppresses the escalation row when its text matches a rendered item", () => {
    const { container } = render(
      <ProductAccordion
        defaultOpen
        report={makeReport({
          needsAttention: DUP_TEXT,
          needsAttentionSeverity: "blocked",
          currentWeek: [
            makeItem({ id: "c1", text: DUP_TEXT, status: "blocked" }),
          ],
        })}
      />,
    );
    expect(
      container.querySelector('[data-accordion-row="escalation"]'),
    ).not.toBeInTheDocument();
    // The text shows once — as the item row, not also as an escalation.
    expect(screen.getAllByText(DUP_TEXT)).toHaveLength(1);
  });

  it("suppresses the escalation row when its text matches a rendered risk", () => {
    const RISK_TEXT = "Partner is late delivering the final connector API";
    const { container } = render(
      <ProductAccordion
        defaultOpen
        report={makeReport({
          needsAttention: RISK_TEXT,
          needsAttentionSeverity: "at-risk",
          risks: [makeRisk({ id: "k1", problem: RISK_TEXT })],
        })}
      />,
    );
    expect(
      container.querySelector('[data-accordion-row="escalation"]'),
    ).not.toBeInTheDocument();
    // The text shows once — as the risk row, not also as an escalation.
    expect(screen.getAllByText(RISK_TEXT)).toHaveLength(1);
  });

  it("renders a distinct escalation as a leading Risks & Blockers row", () => {
    const { container } = render(
      <ProductAccordion
        defaultOpen
        report={makeReport({
          needsAttention: "Blocked · Development · Vasily",
          needsAttentionSeverity: "blocked",
          currentWeek: [
            makeItem({ id: "c1", text: DUP_TEXT, status: "blocked" }),
          ],
        })}
      />,
    );
    // No standalone banner heading anymore.
    expect(screen.queryByText("Needs Attention")).not.toBeInTheDocument();
    // The escalation surfaces inside Risks & Blockers as an escalation row.
    expect(screen.getByText("Risks & Blockers")).toBeInTheDocument();
    const escalationRow = container.querySelector(
      '[data-accordion-row="escalation"]',
    );
    expect(escalationRow).toBeInTheDocument();
    expect(escalationRow).toHaveTextContent("Blocked · Development · Vasily");
  });
});

describe("ProductAccordion public report scope navigation", () => {
  afterEach(() => vi.restoreAllMocks());

  it("does not replay a product-scope activation in either lead instance", async () => {
    vi.spyOn(HTMLElement.prototype, "scrollIntoView").mockImplementation(
      () => undefined,
    );
    const base = makeWeeklyReportData("open");
    const first = expectDefined(base.leadSections[0]);
    const secondAuthorId = "11111111-1111-4111-8111-bbbbbbbbbbbb";
    const data = weeklyReportReadModelSchema.parse({
      ...base,
      leadSections: [
        first,
        {
          ...first,
          reportSectionId: "22222222-2222-4222-8222-bbbbbbbbbbbb",
          authorId: secondAuthorId,
          authorName: "Bob",
          items: first.items.map((item) => ({
            ...item,
            id: "33333333-3333-4333-8333-bbbbbbbbbbbb",
            text: "Bob's contribution",
          })),
        },
      ],
    });
    const { container, rerender } = renderWeeklyReportPage(data, {
      scope: "lead",
    });
    await screen.findByRole("heading", { name: "Bob" });
    const leadToggles = () =>
      [AUTHOR_ID_A, secondAuthorId].map((authorId) => {
        const root = expectDefined(
          container.querySelector<HTMLElement>(
            `#report-lead-${authorId}-product-${PRODUCT_ID_A}`,
          ),
        );
        return within(root).getByRole("button", { name: /Product Alpha/ });
      });
    expect(
      leadToggles().map((toggle) => toggle.getAttribute("aria-expanded")),
    ).toEqual(["false", "false"]);
    rerender(<WeeklyReportPage scope="product" />);
    fireEvent.click(await screen.findByTitle("Open Product Alpha details"));
    await waitFor(() => {
      const root = expectDefined(
        container.querySelector<HTMLElement>(`#report-product-${PRODUCT_ID_A}`),
      );
      expect(
        within(root).getByRole("button", { name: /Product Alpha/ }),
      ).toHaveAttribute("aria-expanded", "true");
    });

    // HeadReportShell retains this page while its URL scope changes.
    rerender(<WeeklyReportPage scope="lead" />);
    expect(
      leadToggles().map((toggle) => toggle.getAttribute("aria-expanded")),
    ).toEqual(["false", "false"]);

    fireEvent.click(expectDefined(leadToggles()[1]));
    fireEvent.click(screen.getByTitle("Jump to Alice's section"));
    expect(
      leadToggles().map((toggle) => toggle.getAttribute("aria-expanded")),
    ).toEqual(["false", "true"]);
  });
});
