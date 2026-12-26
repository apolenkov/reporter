import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { weeklyReportReadModelSchema } from "@weeklyreport/shared";
import { afterEach, describe, expect, it, vi } from "vitest";

import { requestJumpTarget } from "../../../../../shared/lib/keyboard/keyboard-events";
import { expectDefined } from "../../../../../test-utils/expect-defined.js";
import {
  makeItem,
  makeReport,
  makeRisk,
  ProductRowFixture,
  reportWithContent,
} from "../../product/product-accordion.fixtures.js";
import { renderWeeklyReportPage } from "../weekly-report-content/weekly-report-page-test-harness";
import { WeeklyReportPage } from "../weekly-report-page/weekly-report-page";
import { AUTHOR_ID_A, makeWeeklyReportData, PRODUCT_ID_A } from "./weekly-report-page-harness";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/head/report",
}));

describe("ProductRow — highlighted scroll motion", () => {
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
        <ProductRowFixture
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

  it("keeps a manual collapse until the next explicit navigation", () => {
    const { rerender } = render(
      <ProductRowFixture report={reportWithContent} highlighted navigationEpoch={1} />,
    );
    const toggle = screen.getByRole("button", { name: /Product Alpha/ });
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    rerender(
      <ProductRowFixture report={{ ...reportWithContent }} highlighted navigationEpoch={1} />,
    );
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    rerender(
      <ProductRowFixture report={{ ...reportWithContent }} highlighted navigationEpoch={2} />,
    );
    expect(toggle).toHaveAttribute("aria-expanded", "true");
  });
});

// Escalation folds into Risks & Blockers as a leading row, not a separate banner.
describe("ProductRow — escalation folds into Risks", () => {
  const DUP_TEXT = "Auth refactor blocked: waiting on IdP access";

  it("suppresses the escalation row when its text matches a rendered item", () => {
    const { container } = render(
      <ProductRowFixture
        defaultOpen
        report={makeReport({
          needsAttention: DUP_TEXT,
          needsAttentionSeverity: "blocked",
          currentWeek: [makeItem({ id: "c1", text: DUP_TEXT, status: "blocked" })],
        })}
      />,
    );
    expect(container.querySelector('[data-accordion-row="escalation"]')).not.toBeInTheDocument();
    // The text shows as the item row and as the header essence, not as an escalation.
    expect(container.querySelector('[data-accordion-row="item"]')).toHaveTextContent(DUP_TEXT);
  });

  it("suppresses the escalation row when its text matches a rendered risk", () => {
    const RISK_TEXT = "Partner is late delivering the final connector API";
    const { container } = render(
      <ProductRowFixture
        defaultOpen
        report={makeReport({
          needsAttention: RISK_TEXT,
          needsAttentionSeverity: "at-risk",
          risks: [makeRisk({ id: "k1", problem: RISK_TEXT })],
        })}
      />,
    );
    expect(container.querySelector('[data-accordion-row="escalation"]')).not.toBeInTheDocument();
    // The text shows as the risk row and as the header essence, not as an escalation.
    expect(container.querySelector('[data-accordion-row="risk"]')).toHaveTextContent(RISK_TEXT);
  });

  it("renders a distinct escalation as a leading Risks & Blockers row", () => {
    const { container } = render(
      <ProductRowFixture
        defaultOpen
        report={makeReport({
          needsAttention: "Blocked · Development · Vasily",
          needsAttentionSeverity: "blocked",
          currentWeek: [makeItem({ id: "c1", text: DUP_TEXT, status: "blocked" })],
        })}
      />,
    );
    // No standalone banner heading anymore.
    expect(screen.queryByText("Needs Attention")).not.toBeInTheDocument();
    // The escalation surfaces inside Risks & Blockers as an escalation row.
    expect(screen.getByText("Risks & Blockers")).toBeInTheDocument();
    const escalationRow = container.querySelector('[data-accordion-row="escalation"]');
    expect(escalationRow).toBeInTheDocument();
    expect(escalationRow).toHaveTextContent("Blocked · Development · Vasily");
  });
});

describe("ProductRow public report scope navigation", () => {
  afterEach(() => vi.restoreAllMocks());

  it("does not replay a product-scope activation in either lead instance", async () => {
    vi.spyOn(HTMLElement.prototype, "scrollIntoView").mockImplementation(() => undefined);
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
          container.querySelector<HTMLElement>(`#report-lead-${authorId}-product-${PRODUCT_ID_A}`),
        );
        return within(root).getByRole("button", { name: /Product Alpha/ });
      });
    expect(leadToggles().map((toggle) => toggle.getAttribute("aria-expanded"))).toEqual([
      "false",
      "false",
    ]);
    rerender(<WeeklyReportPage scope="product" />);
    fireEvent.click(await screen.findByRole("button", { name: /Product Alpha/ }));
    await waitFor(() => {
      const root = expectDefined(
        container.querySelector<HTMLElement>(`#report-product-${PRODUCT_ID_A}`),
      );
      expect(within(root).getByRole("button", { name: /Product Alpha/ })).toHaveAttribute(
        "aria-expanded",
        "true",
      );
    });

    // HeadReportShell retains this page while its URL scope changes.
    rerender(<WeeklyReportPage scope="lead" />);
    expect(leadToggles().map((toggle) => toggle.getAttribute("aria-expanded"))).toEqual([
      "false",
      "false",
    ]);

    fireEvent.click(expectDefined(leadToggles()[1]));
    act(() => {
      requestJumpTarget(`report-lead-${AUTHOR_ID_A}`);
    });
    expect(leadToggles().map((toggle) => toggle.getAttribute("aria-expanded"))).toEqual([
      "false",
      "true",
    ]);
  });
});

it("opens a closed product without motion before centering a linked risk on the report page", async () => {
  const base = makeWeeklyReportData("open");
  const section = expectDefined(base.leadSections[0]);
  const id = "90000000-0000-4000-8000-000000000002";
  const risk = {
    id,
    stableId: id,
    projectId: PRODUCT_ID_A,
    risk: "Pending review",
    severity: "blocked",
    impact: "Delay",
    mitigation: "Escalate",
    stageNames: ["Development"],
  };
  const data = weeklyReportReadModelSchema.parse({
    ...base,
    leadSections: [{ ...section, risks: [risk] }],
  });
  const states: string[] = [];
  const scroll = vi.spyOn(HTMLElement.prototype, "scrollIntoView").mockImplementation(() => {
    const target = document.activeElement;
    if (target?.id === `report-risk-${id}`) {
      const panel = target.closest<HTMLElement>('[role="region"]');
      states.push(panel?.dataset.riskJump ?? "animated");
    }
  });
  window.history.replaceState(null, "", `#report-risk-${id}`);
  try {
    renderWeeklyReportPage(data, { scope: "lead" });
    const target = await screen.findByText("Pending review", {
      selector: "[data-accordion-row=risk] *",
    });
    await waitFor(() => {
      expect(target.closest("[data-accordion-row]")).toHaveFocus();
    });
    expect(target.closest("[inert]")).toBeNull();
    expect(states).toEqual(["instant"]);
    expect(target.closest('[role="region"]')).toHaveClass(
      "data-[risk-jump=instant]:transition-none",
    );
    expect(target.closest("[data-risk-jump]")).toBeNull();
  } finally {
    window.history.replaceState(null, "", window.location.pathname);
    scroll.mockRestore();
  }
});
