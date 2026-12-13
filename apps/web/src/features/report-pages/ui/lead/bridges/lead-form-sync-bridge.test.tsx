import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { reportSectionReadModelSchema } from "@weeklyreport/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { RiskEntry } from "../../../../report-sections";
import { makeDraftMergeSection } from "../../../../report-sections/model/lead-form/draft/lead-form-draft-merge-test-fixtures";
import { InMemoryLeadFormWriteAdapter } from "../../../../report-sections/model/lead-form/lead-form-write-port.in-memory";
import { useLeadFormDraft } from "../../../../report-sections/model/lead-form/use-lead-form-draft";
import { useLeadFormQuickAdd } from "../../../../report-sections/model/lead-form/use-lead-form-quick-add";
import { mapLeadProducts } from "../../../../report-sections/model/lead-form-periods-products";
import { mapLeadRisks } from "../../../../report-sections/model/lead-form-risks";
import { buildDraftActions } from "../chrome/lead-form-draft-actions";
import { useLeadFormAddSignals } from "../chrome/use-lead-form-add-signals";
import { LeadFormSyncBridge } from "./lead-form-sync-bridge";
import { buildProduct, Harness } from "./lead-form-sync-bridge.fixtures";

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

it("preserves both public pipeline edits in one React batch through the latest raw draft", () => {
  const initial = makeDraftMergeSection();
  const section = reportSectionReadModelSchema.parse({
    ...initial,
    risks: initial.risks.map((risk) => ({
      ...risk,
      severity: "blocked",
      stageNames: ["Analysis"],
    })),
    projects: initial.projects.map((project) => ({
      ...project,
      trafficLight: "yellow",
      stageSet: [
        ...project.stageSet,
        {
          stageId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaac",
          stageName: "Analysis",
          sortOrder: 3,
        },
      ],
      ownedStages: [
        ...project.ownedStages.map((stage) => ({ ...stage, status: null })),
        {
          stageId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaac",
          stageName: "Analysis",
          sortOrder: 3,
          status: "yellow",
        },
      ],
    })),
  });
  const writePort = new InMemoryLeadFormWriteAdapter({
    saveDraft: () => Promise.resolve(section),
    submit: () => Promise.resolve(section),
  });

  function DraftPipeline() {
    const draft = useLeadFormDraft({
      generation: `${section.reportId}:${section.reportSectionId}`,
      serverSection: section,
      sectionIdForActions: section.reportSectionId,
      serverReadOnly: false,
      refetchSection: () => Promise.resolve(),
      crossAuthors: [],
      isEveryone: false,
      writePort,
    });
    const products = draft.draft ? mapLeadProducts(draft.draft) : [];
    const risks = draft.draft ? mapLeadRisks(draft.draft) : [];
    const quickAdd = useLeadFormQuickAdd({
      apply: draft.apply,
      generation: draft.generation,
      loaded: { products, currentWeekItems: [], nextWeekItems: [] },
    });
    const signals = useLeadFormAddSignals();
    const actions = buildDraftActions(
      { ...draft, ...quickAdd },
      signals,
      {
        products,
      },
      section,
    );
    return (
      <LeadFormSyncBridge.Provider
        products={products}
        risks={risks}
        onProductsChange={actions.onProductsChange}
        onRisksChange={actions.onRisksChange}
      >
        <output data-testid="raw-draft">{JSON.stringify(draft.draft)}</output>
        <LeadFormSyncBridge.Pipeline />
      </LeadFormSyncBridge.Provider>
    );
  }

  render(<DraftPipeline />);
  const development = screen.getByRole("button", { name: /^Development:/ });
  const testing = screen.getByRole("button", { name: /^Testing:/ });
  expect(
    screen.getByRole("button", { name: /^Analysis: Blocked/ }),
  ).toBeInTheDocument();
  act(() => {
    fireEvent.click(development);
    fireEvent.click(testing);
  });
  const current = reportSectionReadModelSchema.parse(
    JSON.parse(screen.getByTestId("raw-draft").textContent),
  );
  expect(current.projects[0]?.ownedStages.map((stage) => stage.status)).toEqual(
    ["green", "green", "yellow"],
  );
});

describe("LeadFormSyncBridge", () => {
  it("renders Pipeline + Risks with the same data passed to the Provider", () => {
    const product = buildProduct();
    const risk: RiskEntry = {
      id: "r1",
      productId: "crm",
      productName: "CRM Platform",
      stageNames: ["Dev"],
      severity: "at-risk",
      text: "pre-existing",
      impact: "",
      mitigation: "",
    };

    render(<Harness initialProducts={[product]} initialRisks={[risk]} />);

    // Pipeline rendered with product name (appears in both pipeline header and risk card)
    expect(screen.getAllByText("CRM Platform").length).toBeGreaterThanOrEqual(
      1,
    );
    // Risk preview card surfaces the risk text (no inline textarea — editing
    // happens in RiskEditDialog; the main UI shows a read-only preview).
    expect(screen.getByText("pre-existing")).toBeInTheDocument();
  });

  it("quick-add Blocker: opens the risk dialog pre-set to severity blocked", async () => {
    // The external prefill routes a "Blocker" through the create dialog
    // pre-set to blocked, not the pipeline-derived at-risk default (no
    // stage is pipeline-flagged here).
    const user = userEvent.setup();
    const product = buildProduct();

    render(<Harness initialProducts={[product]} initialRisks={[]} />);

    await user.click(
      screen.getByRole("button", { name: /Quick-add Blocker/i }),
    );

    await screen.findByRole("dialog", { name: /^Add risk/ });
    expect(screen.getByRole("button", { name: /Blocked/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: /At Risk/i })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("a bridge remount does NOT reopen the dialog from a stale external prefill", async () => {
    // The external prefill lives in the persistent parent; the bridge remounts
    // on the slides<->edit toggle. A stale (already-consumed) prefill must not
    // reopen the create dialog on remount — mirrors the useEditableListDialog
    // stale-signal guard.
    const user = userEvent.setup();
    const product = buildProduct();

    render(<Harness initialProducts={[product]} initialRisks={[]} />);

    await user.click(
      screen.getByRole("button", { name: /Quick-add Blocker/i }),
    );
    await screen.findByRole("dialog", { name: /^Add risk/ });
    // The prefill (signal 1) stays set in the persistent parent.
    await user.click(screen.getByRole("button", { name: /^Cancel$/i }));
    expect(
      screen.queryByRole("dialog", { name: /^Add risk/ }),
    ).not.toBeInTheDocument();

    // Remount the bridge; the still-set prefill must NOT reopen the dialog.
    await user.click(screen.getByRole("button", { name: /Remount bridge/i }));
    expect(
      screen.queryByRole("dialog", { name: /^Add risk/ }),
    ).not.toBeInTheDocument();

    // A genuine later quick-add still opens (guard advances on strict increase).
    await user.click(
      screen.getByRole("button", { name: /Quick-add Blocker/i }),
    );
    expect(
      await screen.findByRole("dialog", { name: /^Add risk/ }),
    ).toBeInTheDocument();
  });

  it("clicking Edit on a risk opens the RiskEditDialog (edit surface for impact/mitigation)", async () => {
    const user = userEvent.setup();
    const product = buildProduct();
    const risk: RiskEntry = {
      id: "r1",
      productId: "crm",
      productName: "CRM Platform",
      stageNames: ["Dev"],
      severity: "at-risk",
      text: "OAuth delay",
      impact: "",
      mitigation: "",
    };

    render(<Harness initialProducts={[product]} initialRisks={[risk]} />);

    const editBtn = screen.getByRole("button", {
      name: /Edit risk for CRM Platform/i,
    });
    await user.click(editBtn);

    // Dialog renders with the existing risk text in a textbox (editing
    // happens here so impact/mitigation can be validated together).
    const textbox = await screen.findByDisplayValue("OAuth delay");
    expect(textbox).toBeInTheDocument();
  });

  it("when readOnly=true, stage chips are static and risks render as preview cards without edit/add controls", () => {
    const product = buildProduct();
    const risk: RiskEntry = {
      id: "r1",
      productId: "crm",
      productName: "CRM Platform",
      stageNames: ["Dev"],
      severity: "at-risk",
      text: "existing",
      impact: "Slips",
      mitigation: "Escalate",
    };

    render(
      <Harness initialProducts={[product]} initialRisks={[risk]} readOnly />,
    );

    // Stage chip is non-interactive in readOnly mode (popover cannot open).
    // The non-empty covering risk floors the rendered status to at-risk even
    // on the read-only surface.
    const devChip = screen.getByRole("img", {
      name: "Dev: At risk by risk — read-only status view",
    });
    expect(devChip).not.toHaveAttribute("tabindex");
    expect(devChip).not.toHaveAttribute("aria-disabled");
    expect(
      screen.queryByRole("button", { name: /^Dev: At risk/ }),
    ).not.toBeInTheDocument();

    // Risk text rendered as plain preview, not a form control.
    expect(screen.getByText("existing")).toBeInTheDocument();

    // Edit / Delete / + Add risk controls are hidden in read-only mode.
    expect(
      screen.queryByRole("button", { name: /Edit risk/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Delete risk/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /\+ Add risk/i }),
    ).not.toBeInTheDocument();
  });
});
