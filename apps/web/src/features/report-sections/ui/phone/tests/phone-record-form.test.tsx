// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { showOnPhone } from "../../../../../shared/hooks/viewport/show-on-phone.test-support";
import type { KanbanItem, Product } from "../../../model/status-overview-next-step/types";
import { createItemEditDraftStore } from "../../item-edit-dialog/item-edit-draft-store";
import { ItemInlineEditor } from "../../item-inline-editor/item-inline-editor";
import { OverviewRecordSurface } from "../../overview-record-panel/overview-record-surface";

const products: Product[] = [
  {
    id: "product",
    name: "Payments",
    overallStatus: "on-track",
    stages: [
      { stageName: "Development", ownership: "mine", status: "on-track", assignee: "Lead" },
      { stageName: "Testing", ownership: "mine", status: "on-track", assignee: "Lead" },
    ],
  },
];

const saved: KanbanItem = {
  id: "saved",
  parent: { kind: "product", id: "product" },
  productId: "product",
  productName: "Payments",
  activityId: null,
  stageNames: ["Development"],
  status: "in-progress",
  text: "Current result",
  author: "Lead",
};

function open(item: KanbanItem = saved, unstaged = false) {
  const onSave = vi.fn();
  const onCancel = vi.fn();
  render(
    <ItemInlineEditor
      item={item}
      products={unstaged ? products.map((p) => ({ ...p, unstaged, stages: [] })) : products}
      defaultProductId="product"
      week="current"
      stagesForProduct={() => (unstaged ? [] : ["Development", "Testing"])}
      currentUserName="Lead"
      showNextStep={false}
      onSave={onSave}
      onCancel={onCancel}
    />,
  );
  return { onSave, onCancel };
}

const more = () => screen.getByRole("button", { name: /^More/u });

beforeEach(showOnPhone);
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("record window on a phone", () => {
  it("shows the text and the status, and names the rest in one folded line", () => {
    open();
    expect(screen.getByRole("textbox", { name: /Description/u })).toHaveValue("Current result");
    expect(screen.getByRole("button", { name: "Status: In progress" })).toBeVisible();
    expect(more()).toHaveAttribute("aria-expanded", "false");
    expect(more()).toHaveTextContent("Payments · Development");
    expect(screen.getAllByRole("button", { name: "Save" })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
  });

  it("saves a weekly project without showing or requiring stages", async () => {
    const user = userEvent.setup();
    const { onSave } = open({ ...saved, stageNames: [] }, true);
    expect(more()).toHaveTextContent("Payments");
    await user.click(more());
    expect(screen.queryByText(/^Stages?$/iu)).toBeNull();
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ stageNames: [] }));
  });

  it("asks for the reason of a pause and saves it with the status", async () => {
    const user = userEvent.setup();
    const { onSave } = open();
    await user.click(screen.getByRole("button", { name: "Status: In progress" }));
    await user.click(screen.getByRole("menuitem", { name: "Paused" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toBeVisible();
    await user.type(screen.getByRole("textbox", { name: /reason/iu }), "Waiting for access");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ status: "paused", pausedReason: "Waiting for access" }),
    );
  });

  it("opens the folded line when a field behind it fails", async () => {
    const user = userEvent.setup();
    const { onSave } = open({ ...saved, stageNames: [] });
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onSave).not.toHaveBeenCalled();
    expect(more()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("alert")).toBeVisible();
  });

  it("asks before it drops typed text and closes at once without it", async () => {
    const user = userEvent.setup();
    const { onCancel } = open();
    await user.type(screen.getByRole("textbox", { name: /Description/u }), " and more");
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(onCancel).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("keeps the window and the text when Escape leaves the discard question", async () => {
    const user = userEvent.setup();
    const { onSave, onCancel } = open();
    await user.type(screen.getByRole("textbox", { name: /Description/u }), " and more");
    await user.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Discard" })).toBeVisible();
    expect(onCancel).not.toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("textbox", { name: /Description/u })).toHaveValue(
      "Current result and more",
    );
    expect(onCancel).not.toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
  });
});

it("keeps a paused draft and its reason across phone and wide record windows", async () => {
  const media = Object.assign(new EventTarget(), { matches: true });
  vi.stubGlobal("matchMedia", () => media);
  const rotate = (matches: boolean) => {
    media.matches = matches;
    act(() => {
      media.dispatchEvent(new Event("change"));
    });
  };
  const seed = { item: saved, products, activities: [], week: "current" } as const;
  const draftStore = createItemEditDraftStore(seed);
  const onSave = vi.fn();
  const onCancel = vi.fn();
  render(
    <OverviewRecordSurface
      wide
      dirty
      nested={false}
      trigger={{ current: null }}
      close={onCancel}
      cancel={onCancel}
    >
      <ItemInlineEditor
        {...seed}
        defaultProductId="product"
        stagesForProduct={() => ["Development", "Testing"]}
        currentUserName="Lead"
        draftStore={draftStore}
        onSave={onSave}
        onCancel={onCancel}
      />
    </OverviewRecordSurface>,
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Status: In progress" }));
  await user.click(screen.getByRole("menuitem", { name: "Paused" }));
  await user.type(screen.getByRole("textbox", { name: /reason/iu }), "Waiting");
  rotate(false);
  expect(screen.getByDisplayValue("Waiting")).toBeVisible();
  await user.type(screen.getByDisplayValue("Waiting"), " for access");
  rotate(true);
  expect(screen.getByRole("button", { name: "Status: Paused" })).toBeVisible();
  expect(screen.getByRole("textbox", { name: /reason/iu })).toHaveValue("Waiting for access");
  expect(draftStore.getSnapshot().pausedReason).toBe("Waiting for access");
  expect(onSave).not.toHaveBeenCalled();
  expect(onCancel).not.toHaveBeenCalled();
});
