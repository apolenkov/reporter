import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Product, RiskEntry } from "../../../../report-sections";
import { buildProduct, Harness, toast } from "./lead-form-sync-bridge.fixtures";

// Clicking a risk-floored chip surfaces an info toast — mock sonner so the
// assertion doesn't need a mounted <Toaster>.
vi.mock("sonner", () => ({
  toast: { error: vi.fn(), info: vi.fn() },
}));

// The sonner mock is module-level, so its call history persists across tests;
// reset it before each so a toast.info assertion never reads a prior test's call.
beforeEach(() => {
  vi.clearAllMocks();
});

// Risk severity is display-only via applyRiskSeverityFloor — never persisted.
describe("LeadFormSyncBridge — risk-derived chip severity (no persisted write-through)", () => {
  it("saving a Blocked risk renders the covered chip blocked WITHOUT persisting a status", async () => {
    const user = userEvent.setup();
    const onProductsChangeSpy = vi.fn<(next: readonly Product[]) => void>();
    const product = buildProduct({
      stages: [
        {
          stageName: "Planning",
          status: "on-track",
          ownership: "locked",
          assignee: "PM",
        },
        {
          stageName: "Dev",
          status: "on-track",
          ownership: "mine",
          assignee: "Lead",
        },
        {
          stageName: "Testing",
          status: "on-track",
          ownership: "mine",
          assignee: "Lead",
        },
      ],
    });

    render(
      <Harness
        initialProducts={[product]}
        initialRisks={[]}
        onProductsChangeSpy={onProductsChangeSpy}
      />,
    );

    const addBtn = screen.getByRole("button", { name: /\+ Add risk/i });
    await user.click(addBtn);

    const blockedBtn = await screen.findByRole("button", { name: /Blocked/i });
    await user.click(blockedBtn);

    await user.type(screen.getByLabelText(/^Risk \*/i), "Infra outage");
    await user.type(screen.getByLabelText(/^Impact/i), "Work stopped");
    await user.type(screen.getByLabelText(/^Mitigation/i), "Escalate");

    // Dev is not pre-selected (no pipeline flags). Click it.
    const devCheckbox = screen.getByRole("checkbox", { name: "Dev" });
    await user.click(devCheckbox);

    await user.click(screen.getByRole("button", { name: /Save risk/i }));

    // The Dev chip renders blocked via the render-time floor; Planning (locked)
    // and the uncovered Testing chip stay at their explicit on-track.
    expect(
      await screen.findByRole("button", { name: /^Dev: Blocked/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^Testing: On track/ }),
    ).toBeInTheDocument();

    // No status was persisted onto the products — the chip severity is a pure
    // derivation of the covering risk, not a write-through.
    expect(onProductsChangeSpy).not.toHaveBeenCalled();
  });

  it("locked-ownership stages are never derived from a risk", async () => {
    const user = userEvent.setup();
    const onProductsChangeSpy = vi.fn<(next: readonly Product[]) => void>();
    const product = buildProduct({
      stages: [
        {
          stageName: "Planning",
          status: "on-track",
          ownership: "locked",
          assignee: "PM",
        },
        {
          stageName: "Dev",
          status: "on-track",
          ownership: "mine",
          assignee: "Lead",
        },
      ],
    });

    render(
      <Harness
        initialProducts={[product]}
        initialRisks={[]}
        onProductsChangeSpy={onProductsChangeSpy}
      />,
    );

    const addBtn = screen.getByRole("button", { name: /\+ Add risk/i });
    await user.click(addBtn);

    await user.type(screen.getByLabelText(/^Risk \*/i), "Risk");
    await user.type(screen.getByLabelText(/^Impact/i), "Impact");
    await user.type(screen.getByLabelText(/^Mitigation/i), "Mitigation");

    // Dev is the only mine-owned stage — computeInitialStageNames auto-selects it.
    // StageMultiSelect renders "Applied automatically" (non-interactive) for
    // a single stage, so there is no checkbox to click.

    await user.click(screen.getByRole("button", { name: /Save risk/i }));

    // Planning is locked-ownership — the floor never touches it, and nothing is
    // persisted onto the products.
    const planningChip = await screen.findByRole("img", {
      name: "Planning: On track — locked; owned by PM. You don't have edit permissions",
    });
    expect(planningChip).not.toHaveAttribute("tabindex");
    expect(planningChip).not.toHaveAttribute("aria-disabled");
    expect(onProductsChangeSpy).not.toHaveBeenCalled();
  });

  it("BLOCKER regression: adding a product-wide risk does NOT inflate the completeness pill (wiring junction)", async () => {
    // The live wiring is `products={flooredProducts}` +
    // `rawProducts={ctx.products}`. The pill must read RAW status, so a
    // product-wide risk (the Add risk dialog defaults all stages checked)
    // cannot flip empty owned stages to "filled".
    const user = userEvent.setup();
    const onProductsChangeSpy = vi.fn<(next: readonly Product[]) => void>();
    const product = buildProduct({
      stages: [
        {
          stageName: "Dev",
          status: "on-track",
          ownership: "mine",
          assignee: "Lead",
        },
        {
          stageName: "Testing",
          status: "empty",
          ownership: "mine",
          assignee: "Lead",
        },
        {
          stageName: "Support",
          status: "empty",
          ownership: "mine",
          assignee: "Lead",
        },
      ],
    });

    const { container } = render(
      <Harness
        initialProducts={[product]}
        initialRisks={[]}
        onProductsChangeSpy={onProductsChangeSpy}
      />,
    );

    // Baseline: 1 of 3 owned stages filled, incomplete.
    const pillBefore = container.querySelector<HTMLElement>("[data-complete]");
    expect(pillBefore?.textContent).toContain("1/3 Your stages");
    expect(pillBefore?.dataset.complete).toBe("false");

    // Add a product-wide risk: every owned stage checked by default.
    await user.click(screen.getByRole("button", { name: /\+ Add risk/i }));
    await user.type(screen.getByLabelText(/^Risk \*/i), "Product-wide risk");
    await user.type(screen.getByLabelText(/^Impact/i), "Broad impact");
    await user.type(screen.getByLabelText(/^Mitigation/i), "Escalate");
    await user.click(screen.getByRole("button", { name: /Save risk/i }));

    // The risk floors the empty chips for DISPLAY, but completeness reads raw —
    // so the pill is unchanged: still 1/3, still incomplete.
    const pillAfter = container.querySelector<HTMLElement>("[data-complete]");
    expect(pillAfter?.textContent).toContain("1/3 Your stages");
    expect(pillAfter?.dataset.complete).toBe("false");
    // No derived status was persisted onto the products.
    expect(onProductsChangeSpy).not.toHaveBeenCalled();
  });

  it("empty stage covered by own risk renders floored, counts in X/7, stays distinct from explicit status", () => {
    // No-refetch path: raw empty + live risk → re-derive coverage and floor.
    const product = buildProduct({
      stages: [
        {
          stageName: "Dev",
          status: "empty",
          ownership: "mine",
          assignee: "Lead",
        },
        {
          stageName: "Testing",
          status: "on-track",
          ownership: "mine",
          assignee: "Lead",
        },
      ],
    });
    const ownStagedRisk: RiskEntry = {
      id: "r-dev",
      productId: "crm",
      productName: "CRM Platform",
      stageNames: ["Dev"],
      severity: "blocked",
      text: "Dev environment down",
      impact: "Cannot ship",
      mitigation: "Escalate",
    };
    const { container } = render(
      <Harness initialProducts={[product]} initialRisks={[ownStagedRisk]} />,
    );

    // 2. Counts in X/7: the risk-covered empty stage ticks the completeness pill.
    const pill = container.querySelector<HTMLElement>("[data-complete]");
    expect(pill?.textContent).toContain("2/2 Your stages");
    expect(pill?.dataset.complete).toBe("true");

    // 1 + 3. The Dev chip renders floored (blocked) AND announces "by risk", so
    // it is visibly distinct from the explicitly-set Testing chip ("status set").
    expect(
      screen.getByRole("button", { name: "Dev: Blocked by risk" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Testing: On track — status set" }),
    ).toBeInTheDocument();
  });

  it("an unscoped product risk does NOT tick the pill (root-cause guard)", () => {
    // A product risk without named stages must never count an untouched stage.
    // Dev stays uncounted → 1/2.
    const product = buildProduct({
      stages: [
        {
          stageName: "Dev",
          status: "empty",
          ownership: "mine",
          assignee: "Lead",
        },
        {
          stageName: "Testing",
          status: "on-track",
          ownership: "mine",
          assignee: "Lead",
        },
      ],
    });
    const unscopedProductRisk: RiskEntry = {
      id: "r-all",
      productId: "crm",
      productName: "CRM Platform",
      stageNames: [],
      severity: "blocked",
      text: "Product-wide blocker",
      impact: "Broad",
      mitigation: "Escalate",
    };
    const { container } = render(
      <Harness
        initialProducts={[product]}
        initialRisks={[unscopedProductRisk]}
      />,
    );
    const pill = container.querySelector<HTMLElement>("[data-complete]");
    expect(pill?.textContent).toContain("1/2 Your stages");
    expect(pill?.dataset.complete).toBe("false");
  });
});

describe("LeadFormSyncBridge — severity floor and chip toggle", () => {
  const coveringRisk = (overrides?: Partial<RiskEntry>): RiskEntry => ({
    id: "r-dev",
    productId: "crm",
    productName: "CRM Platform",
    stageNames: ["Dev"],
    severity: "at-risk",
    text: "OAuth regression",
    impact: "Delay",
    mitigation: "Escalate",
    ...overrides,
  });

  it("a stale on-track chip renders at the covering risk's severity (floor)", () => {
    // Persisted explicit status says on-track; a non-empty covering blocked
    // risk forces the rendered chip to blocked without any state mutation.
    const product = buildProduct();
    const risk = coveringRisk({ severity: "blocked" });

    render(<Harness initialProducts={[product]} initialRisks={[risk]} />);

    expect(
      screen.getByRole("button", { name: /^Dev: Blocked/ }),
    ).toBeInTheDocument();
    // Uncovered sibling stage stays at its explicit status.
    expect(
      screen.getByRole("button", { name: /^Testing: On track/ }),
    ).toBeInTheDocument();
  });

  it("an orphan explicit blocked stage with no covering risk renders on-track on the live form", () => {
    // The read model already collapses an unbacked severity to on-track; the
    // live form must agree. A stage persisted blocked with NO covering risk
    // renders on-track so the risk-derived view stays authoritative.
    const product = buildProduct({
      stages: [
        {
          stageName: "Dev",
          status: "blocked",
          ownership: "mine",
          assignee: "Lead",
        },
      ],
    });

    render(<Harness initialProducts={[product]} initialRisks={[]} />);

    expect(
      screen.getByRole("button", { name: /^Dev: On track/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^Dev: Blocked/ }),
    ).not.toBeInTheDocument();
  });

  it("clicking an uncovered empty chip toggles it to on-track", async () => {
    const user = userEvent.setup();
    const onProductsChangeSpy = vi.fn<(next: readonly Product[]) => void>();
    const product = buildProduct({
      stages: [
        {
          stageName: "Dev",
          status: "empty",
          ownership: "mine",
          assignee: "Lead",
        },
      ],
    });

    render(
      <Harness
        initialProducts={[product]}
        initialRisks={[]}
        onProductsChangeSpy={onProductsChangeSpy}
      />,
    );

    await user.click(screen.getByRole("button", { name: /^Dev: No status/ }));

    // The toggle applies straight through — no menu, no risk dialog.
    expect(
      screen.queryByRole("dialog", { name: /^Add risk/ }),
    ).not.toBeInTheDocument();
    expect(onProductsChangeSpy).toHaveBeenCalled();
    expect(
      await screen.findByRole("button", { name: /^Dev: On track/ }),
    ).toBeInTheDocument();
  });

  it("clicking a risk-floored chip changes nothing and points at the Risks section", async () => {
    // Dev is persisted on-track but floored to blocked by a covering own risk,
    // so the click is a no-op with an info hint; the lead must edit the risk
    // to change the stage.
    const user = userEvent.setup();
    const onRisksChangeSpy = vi.fn<(next: readonly RiskEntry[]) => void>();
    const onProductsChangeSpy = vi.fn<(next: readonly Product[]) => void>();
    const product = buildProduct();
    const risk = coveringRisk({ severity: "blocked" });

    render(
      <Harness
        initialProducts={[product]}
        initialRisks={[risk]}
        onRisksChangeSpy={onRisksChangeSpy}
        onProductsChangeSpy={onProductsChangeSpy}
      />,
    );

    await user.click(screen.getByRole("button", { name: /^Dev: Blocked/ }));

    expect(toast.info).toHaveBeenCalledWith(
      expect.stringMatching(/covering risk/i),
    );
    expect(onRisksChangeSpy).not.toHaveBeenCalled();
    expect(onProductsChangeSpy).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: /^Dev: Blocked/ }),
    ).toBeInTheDocument();
  });

  it("a foreign risk floors the mine chip for display, hints, and does not block its toggle", async () => {
    // Everyone mode: a co-owner's covering risk colors the chip (display
    // floor). The toggle guard stays on own risks, so the lead still sets
    // their own status; a non-blocking hint explains the unchanged color.
    const user = userEvent.setup();
    const onProductsChangeSpy = vi.fn<(next: readonly Product[]) => void>();
    const product = buildProduct({
      stages: [
        {
          stageName: "Dev",
          status: "on-track",
          ownership: "mine",
          assignee: "Lead",
        },
      ],
    });
    const foreignRisk = coveringRisk({
      id: "r-foreign",
      foreign: true,
      authorName: "Other Lead",
    });

    render(
      <Harness
        initialProducts={[product]}
        initialRisks={[]}
        displayRisks={[foreignRisk]}
        onProductsChangeSpy={onProductsChangeSpy}
      />,
    );

    await user.click(screen.getByRole("button", { name: /^Dev: At risk/ }));

    expect(toast.info).toHaveBeenCalledWith(
      "Another reporter's risk keeps this stage colored until that risk is resolved.",
    );
    expect(onProductsChangeSpy).toHaveBeenCalled();
  });

  it("an untouched mine stage covered only by a foreign risk colors but does not count", () => {
    const product = buildProduct({
      stages: [
        {
          stageName: "Dev",
          status: "empty",
          ownership: "mine",
          assignee: "Lead",
        },
        {
          stageName: "Testing",
          status: "on-track",
          ownership: "mine",
          assignee: "Lead",
        },
      ],
    });
    const foreignRisk = coveringRisk({
      id: "r-foreign",
      severity: "blocked",
      foreign: true,
      authorName: "Other Lead",
    });

    const { container } = render(
      <Harness
        initialProducts={[product]}
        initialRisks={[]}
        displayRisks={[foreignRisk]}
      />,
    );

    expect(
      screen.getByRole("button", { name: /^Dev: Blocked/ }),
    ).toBeInTheDocument();
    const pill = container.querySelector<HTMLElement>("[data-complete]");
    expect(pill?.textContent).toContain("1/2 Your stages");
    expect(pill?.dataset.complete).toBe("false");
  });
});
