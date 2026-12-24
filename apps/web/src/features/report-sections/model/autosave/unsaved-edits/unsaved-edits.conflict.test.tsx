import { act } from "@testing-library/react";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  ACTIVITY_ID,
  CURRENT_ITEM_ID,
  DECISION_ID,
  makeDraftMergeSection,
  RISK_ID,
} from "../../lead-form/draft/lead-form-draft-merge-test-fixtures";
import { editItem, openTab, save, type TabHarness, withItem } from "./unsaved-edits.test-support";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn() } }));

const RELOADED =
  "This section was changed elsewhere. Reloaded the latest version — re-apply your changes and save again.";
const RELOAD_FAILED =
  "This section was changed elsewhere. Reload failed — refresh the page and re-apply your changes.";

const listed = (tab: TabHarness) => tab.core().unsavedEdits?.entries ?? [];
const keys = (tab: TabHarness) => listed(tab).map((entry) => entry.edit.key);
const itemOf = (tab: TabHarness) =>
  tab.core().draft?.items.find((item) => item.id === CURRENT_ITEM_ID);
const changedElsewhere = (section: ReportSectionReadModel) =>
  withItem(section, section.items[1]?.id ?? "", { text: "Written in the other tab" });

function blockTestingStage(tab: TabHarness): void {
  act(() => {
    tab.core().apply({
      kind: "products",
      products: (products) =>
        products.map((product) => ({
          ...product,
          stages: product.stages.map((stage) =>
            stage.stageName === "Testing" ? { ...stage, status: "blocked" as const } : stage,
          ),
        })),
    });
  });
}

function restoreOnly(tab: TabHarness): void {
  const [entry] = listed(tab);
  if (!entry) throw new Error("nothing is listed");
  act(() => tab.core().unsavedEdits?.restore(entry.edit));
}

beforeEach(() => vi.clearAllMocks());

describe("edits a version conflict takes out of the draft", () => {
  it("lists a text typed over a section that another tab replaced", async () => {
    const base = makeDraftMergeSection();
    const tab = openTab(base);
    editItem(tab, CURRENT_ITEM_ID, { text: "Typed here" });

    await tab.deliver({
      section: withItem(base, CURRENT_ITEM_ID, { text: "Written in the other tab" }),
    });

    expect(itemOf(tab)?.text).toBe("Written in the other tab");
    expect(listed(tab)).toMatchObject([
      { origin: "changed", canRestore: true, edit: { change: { fields: { text: "Typed here" } } } },
    ]);
  });

  it("lists a status refused as stale and keeps one notice for it", async () => {
    const base = makeDraftMergeSection();
    const tab = openTab(base);
    editItem(tab, CURRENT_ITEM_ID, { workflowStatus: "done", pausedReason: null });

    await save(tab);
    await tab.deliver({ section: changedElsewhere(base) });

    expect(itemOf(tab)?.workflowStatus).toBe("paused");
    expect(listed(tab)).toMatchObject([
      { edit: { kind: "item", change: { fields: { workflowStatus: "done" } } } },
    ]);
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("lists a stage status, a date, an order, an activity status and a deletion", async () => {
    const base = makeDraftMergeSection();
    const tab = openTab(base);
    const [decision] = base.decisions;
    editItem(tab, CURRENT_ITEM_ID, { priorityRank: 1 });
    act(() => {
      tab.core().apply({
        kind: "activity-status",
        activityId: ACTIVITY_ID,
        status: "red",
      });
      tab.core().apply({ kind: "risks", risks: [] });
      tab.core().apply({
        kind: "decisions",
        decisions: [
          {
            id: DECISION_ID,
            productId: decision?.productId ?? "",
            productName: "Test Product",
            activityId: null,
            text: decision?.text ?? "",
            owner: decision?.owner ?? "",
            impact: decision?.impact ?? "",
            deadline: "2026-12-31",
            stageNames: ["Development"],
          },
        ],
      });
    });
    blockTestingStage(tab);

    await tab.deliver({ section: changedElsewhere(base) });

    expect(listed(tab)).toMatchObject([
      { edit: { kind: "product", stages: [{ stageName: "Testing", status: "red" }] } },
      { edit: { kind: "activity", change: { fields: { status: "red" } } } },
      { edit: { kind: "item", change: { fields: { priorityRank: 1 } } } },
      { origin: "deleted", edit: { kind: "risk", change: { local: { id: RISK_ID } } } },
      { edit: { kind: "decision", change: { fields: { deadline: new Date("2026-12-31") } } } },
    ]);
  });

  it("puts one edit back over the newer version and sends it with that version", async () => {
    const base = makeDraftMergeSection();
    const tab = openTab(base);
    editItem(tab, CURRENT_ITEM_ID, { workflowStatus: "done", pausedReason: null });
    const newer = withItem(base, CURRENT_ITEM_ID, { text: "Written in the other tab" });
    await tab.deliver({ section: newer });

    restoreOnly(tab);

    expect(itemOf(tab)).toMatchObject({
      text: "Written in the other tab",
      workflowStatus: "done",
      pausedReason: null,
    });
    expect(tab.core().unsavedEdits).toBeNull();
    await save(tab);
    expect(tab.saveDraft.mock.lastCall?.[0]).toMatchObject({ version: newer.version });
  });

  it("puts a stage status back and derives the product status from it", async () => {
    const base = makeDraftMergeSection();
    const tab = openTab(base);
    blockTestingStage(tab);
    const authored = tab.core().draft?.projects[0]?.trafficLight;
    expect(authored).not.toBe(base.projects[0]?.trafficLight);
    await tab.deliver({ section: changedElsewhere(base) });

    restoreOnly(tab);

    const restored = tab.core().draft?.projects[0];
    expect(restored?.ownedStages).toContainEqual(
      expect.objectContaining({ stageName: "Testing", status: "red" }),
    );
    expect(restored?.trafficLight).toBe(authored);
    expect(listed(tab)).toEqual([]);
  });

  it("leaves refused input to the record editor that still shows it", async () => {
    const base = makeDraftMergeSection();
    const tab = openTab(base);
    editItem(tab, CURRENT_ITEM_ID, { text: "Typed in the open editor" });
    // The editor's save settles only after the author decides about the input.
    await act(async () => {
      void tab.core().savePersisted("editor");
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await tab.deliver({ section: changedElsewhere(base) });

    expect(tab.core().saveRecovery?.token).toBe("editor");
    expect(listed(tab)).toEqual([]);
  });

  it("stays quiet about a value the server already has", async () => {
    const base = makeDraftMergeSection();
    const tab = openTab(base);
    editItem(tab, CURRENT_ITEM_ID, { workflowStatus: "done", pausedReason: null, text: "Same" });

    await save(tab);
    await tab.deliver({
      section: withItem(base, CURRENT_ITEM_ID, {
        workflowStatus: "done",
        pausedReason: null,
        text: "Same",
      }),
    });

    expect(tab.core().unsavedEdits).toBeNull();
  });

  it("shows only the fields the server does not have", async () => {
    const base = makeDraftMergeSection();
    const tab = openTab(base);
    editItem(tab, CURRENT_ITEM_ID, { priorityRank: 1, text: "Same" });

    await tab.deliver({ section: withItem(base, CURRENT_ITEM_ID, { text: "Same" }) });

    expect(listed(tab)).toMatchObject([{ edit: { change: { fields: { priorityRank: 1 } } } }]);
    expect(listed(tab)[0]?.edit).not.toHaveProperty("change.fields.text");
  });

  it("returns a record that the other tab deleted", async () => {
    const base = makeDraftMergeSection();
    const tab = openTab(base);
    editItem(tab, CURRENT_ITEM_ID, { text: "Typed here" });

    await tab.deliver({ section: { ...base, version: 2, items: base.items.slice(1) } });

    expect(listed(tab)).toMatchObject([{ origin: "missing", canRestore: true }]);
    restoreOnly(tab);
    expect(itemOf(tab)?.text).toBe("Typed here");
    expect(tab.core().unsavedEdits).toBeNull();
  });

  it("offers only a copy when the new version cannot be edited", async () => {
    const base = makeDraftMergeSection();
    const tab = openTab(base);
    editItem(tab, CURRENT_ITEM_ID, { text: "Typed here" });

    await tab.deliver({ section: { ...base, version: 2, status: "submitted" }, readOnly: true });

    expect(listed(tab)).toMatchObject([{ canRestore: false }]);
  });

  it("adds edits of a second conflict and keeps the first ones", async () => {
    const base = makeDraftMergeSection();
    const tab = openTab(base);
    editItem(tab, CURRENT_ITEM_ID, { text: "Typed here" });
    const second = withItem(base, CURRENT_ITEM_ID, { text: "Other tab, first" });
    await tab.deliver({ section: second });
    editItem(tab, CURRENT_ITEM_ID, { priorityRank: 7 });

    await tab.deliver({
      section: withItem(second, CURRENT_ITEM_ID, { text: "Other tab, second" }),
    });

    expect(listed(tab)).toMatchObject([
      { edit: { change: { fields: { text: "Typed here", priorityRank: 7 } } } },
    ]);
  });

  it("compares with the saved version before the query catches up", async () => {
    const base = makeDraftMergeSection();
    const tab = openTab(base);
    const saved = withItem(base, CURRENT_ITEM_ID, { text: "Saved here" });
    tab.saveDraft.mockResolvedValueOnce(saved);
    editItem(tab, CURRENT_ITEM_ID, { text: "Saved here" });
    await save(tab);
    editItem(tab, CURRENT_ITEM_ID, { priorityRank: 7 });

    await tab.deliver({
      section: withItem(saved, CURRENT_ITEM_ID, { text: "Other tab", priorityRank: 3 }),
    });

    expect(listed(tab)[0]?.edit).toMatchObject({ change: { fields: { priorityRank: 7 } } });
    expect(listed(tab)[0]?.edit).not.toHaveProperty("change.fields.text");
  });
});

describe("the notice of a version conflict", () => {
  it("is one toast when nothing was lost", async () => {
    const base = makeDraftMergeSection();
    const tab = openTab(base);
    editItem(tab, CURRENT_ITEM_ID, { text: "Typed here" });
    tab.refetchSection.mockResolvedValue(2);

    await save(tab);
    // The text stays over the newer version, so there is nothing to list.
    expect(toast.error).not.toHaveBeenCalled();
    await tab.deliver({ section: changedElsewhere(base) });

    expect(itemOf(tab)?.text).toBe("Typed here");
    expect(tab.core().unsavedEdits).toBeNull();
    expect(vi.mocked(toast.error).mock.calls).toEqual([[RELOADED]]);
  });

  it("keeps the list through a failed reload and loads again on request", async () => {
    const base = makeDraftMergeSection();
    const tab = openTab(base);
    tab.refetchSection.mockRejectedValueOnce(new Error("offline"));
    editItem(tab, CURRENT_ITEM_ID, { workflowStatus: "done", pausedReason: null });

    await save(tab);

    expect(tab.core().unsavedEdits).toMatchObject({ reload: "failed" });
    expect(listed(tab)).toMatchObject([{ canRestore: false }]);
    expect(toast.error).not.toHaveBeenCalledWith(RELOAD_FAILED);

    await act(async () => {
      tab.core().unsavedEdits?.loadAgain();
      await Promise.resolve();
    });
    await tab.deliver({ section: changedElsewhere(base) });

    expect(tab.core().unsavedEdits).toMatchObject({ reload: "done" });
    expect(listed(tab)).toMatchObject([{ canRestore: true }]);
  });

  it("warns before the page closes while edits are listed, and closes on request", async () => {
    const base = makeDraftMergeSection();
    const tab = openTab(base);
    editItem(tab, CURRENT_ITEM_ID, { priorityRank: 1 });
    await tab.deliver({ section: changedElsewhere(base) });
    const leaving = () => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(tab.core().dirty).toBe(false);
    expect(leaving()).toBe(true);

    act(() => tab.core().unsavedEdits?.close());

    expect(tab.core().unsavedEdits).toBeNull();
    expect(leaving()).toBe(false);
  });
});

describe("where the list belongs", () => {
  it("hides from another section and returns with its own", async () => {
    const base = makeDraftMergeSection();
    const other = {
      ...base,
      reportId: "22222222-2222-4222-8222-2222222222bb",
      reportSectionId: "11111111-1111-4111-8111-1111111111bb",
    };
    const tab = openTab(base);
    editItem(tab, CURRENT_ITEM_ID, { priorityRank: 1 });
    const newer = changedElsewhere(base);
    await tab.deliver({ section: newer });
    expect(keys(tab)).toHaveLength(1);

    await tab.deliver({ section: other });
    expect(tab.core().unsavedEdits).toBeNull();

    await tab.deliver({ section: newer });
    expect(keys(tab)).toHaveLength(1);
  });

  it("outlives a change of the report view, even while the reload is pending", async () => {
    const base = makeDraftMergeSection();
    const tab = openTab(base);
    const reload = Promise.withResolvers<unknown>();
    tab.refetchSection.mockReturnValue(reload.promise);
    editItem(tab, CURRENT_ITEM_ID, { workflowStatus: "done", pausedReason: null });
    await save(tab);

    await tab.deliver({ section: base, view: "edit" });
    await act(async () => {
      reload.resolve(2);
      await reload.promise;
    });
    await tab.deliver({ section: changedElsewhere(base), view: "edit" });

    expect(listed(tab)).toMatchObject([
      { edit: { change: { fields: { workflowStatus: "done" } } } },
    ]);
  });
});
