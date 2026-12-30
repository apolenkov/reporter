import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import type { StatusOverviewItem, StatusOverviewModel } from "../../../../../report-sections";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import {
  createOverviewPlanState,
  overviewPlanInput,
  type OverviewPlanState,
} from "./overview-plan-command";
import { OverviewPlanComposer } from "./overview-plan-composer";
import type { ComposerProps } from "./overview-plan-composer-fields";

type SectionItem = ReportSectionReadModel["items"][number];

const ITEM_TEXT = "Ship the export";

const editor = {
  generation: "generation-1",
  draft: {
    section: {
      projects: [],
      activities: [],
      items: [],
    } as unknown as ReportSectionReadModel,
  },
  view: { viewModel: { products: [], activityOptions: [] } },
} as unknown as ReadyEditor;

const model = { units: [] } as unknown as StatusOverviewModel;

const item = {
  key: "current:item-1",
  recordId: "item-1",
  source: "current",
  editTarget: null,
  stableId: "stable-1",
  text: ITEM_TEXT,
  stageNames: [],
  canResolve: true,
  canRestore: false,
} as unknown as StatusOverviewItem;

const raw = {
  id: "item-1",
  stableId: "stable-1",
  type: "current",
  text: ITEM_TEXT,
  stageNames: [],
  projectId: null,
  activityId: null,
} as unknown as SectionItem;

function openState(): OverviewPlanState {
  return createOverviewPlanState(editor, model, {
    item,
    raw,
    source: { kind: "current", recordId: "item-1" },
    mode: "resolve",
  });
}

function composerProps(
  state: OverviewPlanState,
  overrides: Partial<ComposerProps> = {},
): ComposerProps {
  return {
    state,
    pending: false,
    blockedReason: null,
    recoveryReason: null,
    error: null,
    onChoose: vi.fn(),
    onChange: vi.fn(),
    onSubmit: vi.fn(),
    onCancel: vi.fn(),
    ...overrides,
  };
}

// Reports whether the composer's beforeunload listener asks for confirmation.
function unloadPrevented(): boolean {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

const PRODUCT_ID = "product-1";
const WEEKLY_ID = "weekly";
const LOCKED_ID = "locked";

const productEditor = {
  ...editor,
  draft: {
    section: {
      projects: [
        {
          projectId: PRODUCT_ID,
          stageSet: [{ stageName: "Development" }],
          ownedStages: [{ stageName: "Development" }],
        },
        { projectId: WEEKLY_ID, stageSet: [], ownedStages: [] },
        { projectId: LOCKED_ID, stageSet: [{ stageName: "Testing" }], ownedStages: [] },
      ],
      activities: [],
      items: [],
    } as unknown as ReportSectionReadModel,
  },
  view: {
    viewModel: {
      products: [
        { id: PRODUCT_ID, name: "CRM" },
        { id: WEEKLY_ID, name: "Weekly" },
        { id: LOCKED_ID, name: "Locked" },
      ],
      activityOptions: [],
    },
  },
} as unknown as ReadyEditor;

function openedWithOutcome(state: OverviewPlanState): OverviewPlanState {
  return { ...state, fields: { ...state.fields, outcome: "done" } };
}

function parentSection(): HTMLDetailsElement {
  const details = screen.getByText("Parent and stages").closest("details");
  if (!details) throw new Error("Parent and stages section is missing");
  return details;
}

describe("OverviewPlanComposer parent section", () => {
  const unresolvedState = () =>
    openedWithOutcome(
      createOverviewPlanState(productEditor, model, {
        item,
        raw,
        source: { kind: "current", recordId: "item-1" },
        mode: "resolve",
      }),
    );

  const chosenProductState = (): OverviewPlanState => {
    const state = unresolvedState();
    return {
      ...state,
      fields: {
        ...state.fields,
        parent: { kind: "product", id: PRODUCT_ID },
        stageNames: ["Development"],
      },
    };
  };

  it("opens the section when the parent is unresolved at mount", () => {
    render(<OverviewPlanComposer {...composerProps(unresolvedState())} />);

    expect(parentSection().open).toBe(true);
  });

  it("clears stages for weekly work, hides the picker and restores the owned choice", () => {
    let state = chosenProductState();
    const onChange: ComposerProps["onChange"] = (patch) => {
      state = { ...state, fields: { ...state.fields, ...patch } };
    };
    const view = () => <OverviewPlanComposer {...composerProps(state, { onChange })} />;
    const { rerender } = render(view());
    const details = parentSection();
    details.open = true;
    fireEvent(details, new Event("toggle"));
    const choose = (id: string) => {
      fireEvent.change(within(details).getByRole("combobox"), {
        target: { value: `product:${id}` },
      });
      rerender(view());
    };

    choose(WEEKLY_ID);
    expect(overviewPlanInput(state)).toMatchObject({
      parent: { kind: "product", id: WEEKLY_ID },
      stageNames: [],
    });
    expect(within(details).queryByRole("group", { name: "Stage" })).toBeNull();
    expect(within(details).queryByRole("status")).toBeNull();

    choose(LOCKED_ID);
    expect(within(details).getByRole("status")).toHaveTextContent("No stages are assigned");
    expect(() => overviewPlanInput(state)).toThrow("Select at least one stage.");

    choose(PRODUCT_ID);
    expect(within(details).getByRole("group", { name: "Stage" })).toBeInTheDocument();
    expect(overviewPlanInput(state).stageNames).toEqual(["Development"]);
  });

  it("keeps the section open and shows stages after choosing a Parent", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <OverviewPlanComposer {...composerProps(unresolvedState(), { onChange })} />,
    );

    fireEvent.change(screen.getByRole("combobox", { name: "Report object" }), {
      target: { value: `product:${PRODUCT_ID}` },
    });
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        parent: { kind: "product", id: PRODUCT_ID },
      }),
    );

    rerender(<OverviewPlanComposer {...composerProps(chosenProductState(), { onChange })} />);

    const details = parentSection();
    expect(details.open).toBe(true);
    expect(within(details).getByRole("group", { name: "Stage" })).toBeInTheDocument();
  });

  it("stays collapsed when the lead collapses it and then chooses a Parent", () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <OverviewPlanComposer {...composerProps(unresolvedState(), { onChange })} />,
    );

    const details = parentSection();
    details.open = false;
    fireEvent(details, new Event("toggle"));
    expect(details.open).toBe(false);

    rerender(<OverviewPlanComposer {...composerProps(chosenProductState(), { onChange })} />);

    expect(parentSection().open).toBe(false);
  });
});

describe("OverviewPlanComposer unload guard", () => {
  it("does not prompt on unload while the composer is pristine", () => {
    const state = openState();
    render(<OverviewPlanComposer {...composerProps(state)} />);

    expect(unloadPrevented()).toBe(false);
  });

  it("does not prompt on unload after only an outcome is chosen", () => {
    const state = openState();
    render(
      <OverviewPlanComposer
        {...composerProps({
          ...state,
          fields: { ...state.fields, outcome: "done" },
        })}
      />,
    );

    expect(unloadPrevented()).toBe(false);
  });

  it("prompts on unload once input beyond the outcome is edited", () => {
    const state = openState();
    const { rerender } = render(<OverviewPlanComposer {...composerProps(state)} />);

    rerender(
      <OverviewPlanComposer
        {...composerProps({
          ...state,
          fields: { ...state.fields, reason: "Customer request" },
        })}
      />,
    );

    expect(unloadPrevented()).toBe(true);
  });

  it("stops prompting on unload after the input is restored to its opened values", () => {
    const state = openState();
    const { rerender } = render(
      <OverviewPlanComposer
        {...composerProps({
          ...state,
          fields: { ...state.fields, reason: "Customer request" },
        })}
      />,
    );
    expect(unloadPrevented()).toBe(true);

    rerender(<OverviewPlanComposer {...composerProps(state)} />);

    expect(unloadPrevented()).toBe(false);
  });
});
