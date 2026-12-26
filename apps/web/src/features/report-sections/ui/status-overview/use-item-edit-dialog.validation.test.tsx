import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { KanbanItem } from "../../model/status-overview-next-step/types";
import { firstInvalidControl } from "../item-card-status-icons/item-edit-dialog-helpers";
import { weekEntryTextsKey } from "../overview-record-context/overview-duplicate-entry-text";
import { OverviewWeekEntryTexts } from "../overview-record-context/overview-record-context";
import { useItemEditDialog } from "./use-item-edit-dialog";

const sonnerMocks = vi.hoisted(() => ({ warning: vi.fn() }));
vi.mock("sonner", () => ({
  toast: { warning: sonnerMocks.warning, success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

interface DuplicateOffer {
  readonly action: { readonly label: string; readonly onClick: () => void };
}

function lastDuplicateWarning(): { readonly message: string; readonly offer: DuplicateOffer } {
  const call: unknown[] = sonnerMocks.warning.mock.calls.at(-1) ?? [];
  return { message: call[0] as string, offer: call[1] as DuplicateOffer };
}

beforeEach(() => {
  sonnerMocks.warning.mockClear();
});

const product = {
  id: "p",
  name: "Product",
  overallStatus: "on-track" as const,
  stages: [],
};
const activity = { id: "a", name: "Activity" };

describe("canonical item validation", () => {
  it("passes a saved next step unchanged to the movement guard when editing across weeks", () => {
    const onSave = vi.fn();
    const item = {
      id: "i",
      parent: { kind: "product" as const, id: "p" },
      productId: "p",
      productName: "Product",
      activityId: null,
      text: "Current work",
      status: "in-progress" as const,
      author: "Lead",
      stageNames: ["Build"],
      nextStepText: "Saved plan",
    };
    const { result, rerender } = renderHook(
      ({ week }: { week: "current" | "next" }) =>
        useItemEditDialog({
          item,
          products: [product],
          activities: [],
          stagesForProduct: () => ["Build"],
          week,
          onSave,
          onCancel: vi.fn(),
        }),
      { initialProps: { week: "current" as "current" | "next" } },
    );
    rerender({ week: "next" });
    act(() => {
      result.current.handleSave();
    });
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ nextStepText: "Saved plan" }));
    expect(result.current.nextStepText).toBe("Saved plan");
  });

  it("rejects a next step in next week without clearing it", () => {
    const onSave = vi.fn();
    const { result } = renderHook(() =>
      useItemEditDialog({
        item: null,
        products: [product],
        activities: [],
        defaultProductId: "p",
        stagesForProduct: () => ["Build"],
        week: "next",
        contextualCreateValidation: true,
        onSave,
        onCancel: vi.fn(),
      }),
    );
    act(() => {
      result.current.onTextChange("Draft");
      result.current.onNextStepTextChange("Later");
    });
    act(() => {
      result.current.handleSave();
    });
    expect(onSave).not.toHaveBeenCalled();
    expect(result.current.nextStepTextError).toBeTruthy();
    expect(result.current.nextStepText).toBe("Later");
  });

  it("rejects a stage that becomes ineligible for contextual creation", () => {
    const onSave = vi.fn();
    const { result, rerender } = renderHook(
      ({ stages }) =>
        useItemEditDialog({
          item: null,
          products: [product],
          activities: [],
          defaultProductId: "p",
          stagesForProduct: () => stages,
          week: "current",
          contextualCreateValidation: true,
          onSave,
          onCancel: vi.fn(),
        }),
      { initialProps: { stages: ["Build", "Test"] } },
    );
    act(() => {
      result.current.onTextChange("Draft");
      result.current.onStageChange(["Build"]);
    });
    rerender({ stages: ["Test"] });
    act(() => {
      result.current.handleSave();
    });
    expect(onSave).not.toHaveBeenCalled();
    expect(result.current.stageError).toBeTruthy();
    expect(result.current.stageNames).toEqual(["Build"]);
    act(() => {
      result.current.onStageChange([]);
    });
    act(() => {
      result.current.onStageChange(["Test"]);
    });
    act(() => {
      result.current.handleSave();
    });
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ text: "Draft", stageNames: ["Test"] }),
    );
  });

  it("rejects a deleted activity for contextual creation", () => {
    const onSave = vi.fn();
    const { result, rerender } = renderHook(
      ({ activities }) =>
        useItemEditDialog({
          item: null,
          products: [],
          activities,
          defaultActivityId: "a",
          week: "current",
          contextualCreateValidation: true,
          onSave,
          onCancel: vi.fn(),
        }),
      { initialProps: { activities: [activity] } },
    );
    act(() => {
      result.current.onTextChange("Draft");
    });
    rerender({ activities: [] });
    act(() => {
      result.current.handleSave();
    });
    expect(onSave).not.toHaveBeenCalled();
    expect(result.current.parentError).toBeTruthy();
    expect(result.current.text).toBe("Draft");
  });

  it("preserves a historical product and stage when editing", () => {
    const onSave = vi.fn();
    const item = {
      id: "i",
      parent: { kind: "product" as const, id: "old" },
      productId: "old",
      productName: "Old",
      activityId: null,
      text: "Historical",
      status: "in-progress" as const,
      author: "Lead",
      stageNames: ["Former"],
    };
    const { result } = renderHook(() =>
      useItemEditDialog({
        item,
        products: [],
        activities: [],
        week: "current",
        stagesForProduct: () => [],
        contextualCreateValidation: true,
        onSave,
        onCancel: vi.fn(),
      }),
    );
    act(() => {
      result.current.handleSave();
    });
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ productId: "old", stageNames: ["Former"] }),
    );
  });

  it("finds invalid controls only in its own surface", () => {
    const outer = document.createElement("div");
    outer.innerHTML =
      '<div><textarea id="item-text"></textarea></div><div><textarea name="text"></textarea></div>';
    document.body.append(outer);
    const surface = outer.lastElementChild as HTMLElement;
    expect(firstInvalidControl({ text: "Required" }, surface)).toBe(
      surface.querySelector('[name="text"]'),
    );
    outer.remove();
  });
});

const weekEntryTexts = new Map([[weekEntryTextsKey("product", "p", "current"), ["ship importer"]]]);

function guardWrapper({ children }: { readonly children: ReactNode }) {
  return (
    <OverviewWeekEntryTexts.Provider value={weekEntryTexts}>
      {children}
    </OverviewWeekEntryTexts.Provider>
  );
}

function createDraftHook(onSave: (next: KanbanItem) => void, week: "current" | "next") {
  return renderHook(
    () =>
      useItemEditDialog({
        item: null,
        products: [product],
        activities: [],
        defaultProductId: "p",
        stagesForProduct: () => ["Build"],
        week,
        contextualCreateValidation: true,
        onSave,
        onCancel: vi.fn(),
      }),
    { wrapper: guardWrapper },
  );
}

describe("duplicate entry guard", () => {
  it("holds a repeated text back with an Add-anyway choice instead of saving quietly", () => {
    const onSave = vi.fn();
    const { result } = createDraftHook(onSave, "current");
    act(() => {
      result.current.onTextChange(" Ship  IMPORTER ");
      result.current.onStageChange(["Build"]);
    });
    act(() => {
      result.current.handleSave();
    });
    expect(onSave).not.toHaveBeenCalled();
    const warning = lastDuplicateWarning();
    expect(warning.message).toBe("This record already exists for this week.");
    expect(warning.offer.action.label).toBe("Add anyway");
    act(() => {
      warning.offer.action.onClick();
    });
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ text: "Ship  IMPORTER" }));
  });

  it("keeps the typed entry in the form while the choice is open", () => {
    const onSave = vi.fn();
    const { result } = createDraftHook(onSave, "current");
    act(() => {
      result.current.onTextChange("Ship importer");
      result.current.onStageChange(["Build"]);
    });
    act(() => {
      result.current.handleSave();
    });
    expect(result.current.text).toBe("Ship importer");
    expect(onSave).not.toHaveBeenCalled();
  });

  it("saves a new text without asking and skips the guard for a different week", () => {
    const onSave = vi.fn();
    const { result } = createDraftHook(onSave, "next");
    act(() => {
      result.current.onTextChange("Ship importer");
      result.current.onStageChange(["Build"]);
    });
    act(() => {
      result.current.handleSave();
    });
    expect(sonnerMocks.warning).not.toHaveBeenCalled();
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ text: "Ship importer" }));
  });

  it("never asks while editing an existing record", () => {
    const onSave = vi.fn();
    const item = {
      id: "i",
      parent: { kind: "product" as const, id: "p" },
      productId: "p",
      productName: "Product",
      activityId: null,
      text: "Earlier wording",
      status: "in-progress" as const,
      author: "Lead",
      stageNames: ["Build"],
    };
    const { result } = renderHook(
      () =>
        useItemEditDialog({
          item,
          products: [product],
          activities: [],
          week: "current",
          onSave,
          onCancel: vi.fn(),
        }),
      { wrapper: guardWrapper },
    );
    act(() => {
      result.current.onTextChange("SHIP importer");
    });
    act(() => {
      result.current.handleSave();
    });
    expect(sonnerMocks.warning).not.toHaveBeenCalled();
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ text: "SHIP importer" }));
  });
});

it.each([true, false])(
  "uses current input once after a duplicate warning, saved first %s",
  (saved) => {
    const onSave = vi.fn();
    const { result } = createDraftHook(onSave, "current");
    act(() => {
      result.current.onTextChange("Ship importer");
      result.current.onStageChange(["Build"]);
    });
    act(() => {
      result.current.handleSave();
    });
    const warning = lastDuplicateWarning();
    act(() => {
      result.current.onTextChange("Ship importer tomorrow");
    });
    if (saved)
      act(() => {
        result.current.handleSave();
      });
    act(() => {
      warning.offer.action.onClick();
    });
    expect(onSave).toHaveBeenCalledOnce();
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ text: "Ship importer tomorrow" }),
    );
  },
);

it("retires a duplicate offer when the draft closes", () => {
  const onSave = vi.fn();
  const { result, unmount } = createDraftHook(onSave, "current");
  act(() => {
    result.current.onTextChange("Ship importer");
    result.current.onStageChange(["Build"]);
  });
  act(() => {
    result.current.handleSave();
  });
  const warning = lastDuplicateWarning();
  unmount();
  act(() => {
    warning.offer.action.onClick();
  });
  expect(onSave).not.toHaveBeenCalled();
});
