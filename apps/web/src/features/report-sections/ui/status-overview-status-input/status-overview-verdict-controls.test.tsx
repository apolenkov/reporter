import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { showOnPhone } from "../../../../shared/hooks/viewport/show-on-phone.test-support";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import { StatusOverviewItemPreview } from "../status-overview-item-metadata/status-overview-item-preview";
import { VerdictRail } from "./status-overview-verdict-controls";

const pending: StatusOverviewItem = {
  key: "previous:stable-1",
  recordId: "prior-1",
  source: "previous",
  editTarget: null,
  stableId: "stable-1",
  text: "Ship the importer",
  tag: "delivery",
  stageNames: [],
  pausedReason: null,
  resolution: null,
  outcomeHistory: [],
  comments: [],
  canResolve: true,
  canRestore: false,
  workflowStatus: "planned",
  continuity: null,
  verdict: "pending",
};

function setup(onVerdict = vi.fn().mockResolvedValue(null)) {
  const user = userEvent.setup();
  render(<StatusOverviewItemPreview item={pending} onVerdict={onVerdict} />);
  const trigger = screen.getByRole("button", { name: "Done" });
  const choose = (name: string) => user.click(screen.getByRole("button", { name }));
  return { user, onVerdict, trigger, choose };
}

describe("individual prior-plan verdicts", () => {
  it.each(["Paused…", "Won’t do…"])("separates the work from %s on phones", async (label) => {
    showOnPhone();
    try {
      const user = userEvent.setup();
      render(<VerdictRail item={pending} onVerdict={vi.fn()} onDecided={vi.fn()} />);
      const opener = screen.getByRole("button", { name: /What about it/ });
      await user.click(opener);
      await user.click(await screen.findByRole("menuitem", { name: label }));
      const name = `${label} reason — ${pending.text}`;
      const dialog = within(await screen.findByRole("dialog", { name }));
      const heading = within(dialog.getByRole("heading"));
      expect(heading.getByText(pending.text)).toBeVisible();
      const reasonTitle = heading.getByText(`${label} reason`);
      expect(reasonTitle).toBeVisible();
      expect(reasonTitle).toHaveClass("min-h-8", "pe-10");
      await waitFor(() => {
        expect(dialog.getByRole("textbox", { name })).toHaveFocus();
      });
      await user.keyboard("{Escape}");
      await waitFor(() => {
        expect(opener).toHaveFocus();
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("offers all five labelled verdicts without opening a menu", () => {
    const { onVerdict } = setup();
    expect(screen.getByText("What about it?")).toBeVisible();
    const options = screen.getAllByRole("button");
    expect(options.map((o) => o.textContent)).toEqual([
      "Done",
      "Continue this week",
      "Move to next week",
      "Paused…",
      "Won’t do…",
    ]);
    expect(new Set(options.map((o) => o.querySelector("svg")?.innerHTML)).size).toBe(5);
    expect(onVerdict).not.toHaveBeenCalled();
  });
  it.each([
    ["Done", "done"],
    ["Continue this week", "continue"],
    ["Move to next week", "next"],
  ])("records %s in one activation", async (label, verdict) => {
    const { choose, onVerdict } = setup();
    await choose(label);
    expect(onVerdict).toHaveBeenCalledExactlyOnceWith(pending, verdict, undefined);
  });
  it("reaches the second outcome using the keyboard", async () => {
    const { trigger, user, onVerdict } = setup();
    trigger.focus();
    await user.keyboard("{Tab}{Enter}");
    expect(onVerdict).toHaveBeenCalledWith(pending, "continue", undefined);
  });
  it.each([
    ["Paused…", "paused"],
    ["Won’t do…", "wont_do"],
  ])(
    "requires a visible one-line reason for %s and retains it after failure",
    async (label, verdict) => {
      const { user, choose, onVerdict } = setup(vi.fn().mockResolvedValue("Save failed."));
      const anchor = screen.getByRole("button", { name: "Done" });
      await choose(label);
      const name = `${label} reason — ${pending.text}`;
      const dialog = screen.getByRole("dialog", { name });
      const field = within(dialog).getByRole("textbox", { name });
      expect(anchor).toBeInTheDocument();
      expect(anchor).toHaveAttribute("data-plan-outcome");
      await waitFor(() => {
        expect(field).toHaveFocus();
      });
      await user.click(screen.getByRole("button", { name: "Save" }));
      expect(onVerdict).not.toHaveBeenCalled();
      expect(screen.getByRole("alert")).toHaveTextContent("Write a reason, at least one line.");
      await user.type(field, "Dependency unavailable{Enter}");
      expect(await screen.findByText("Save failed.")).toBeVisible();
      expect(dialog).toContainElement(screen.getByRole("alert"));
      expect(field).toHaveValue("Dependency unavailable");
      expect(onVerdict).toHaveBeenCalledWith(pending, verdict, "Dependency unavailable");
    },
  );
  it("returns focus after cancelling an empty reason", async () => {
    const { user, choose } = setup();
    await choose("Paused…");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("textbox")).toBeNull();
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Paused…" })).toHaveFocus();
    });
  });
  it("retains a typed reason after Escape", async () => {
    const { user, choose, onVerdict } = setup();
    await choose("Won’t do…");
    const field = screen.getByRole("textbox");
    await user.type(field, "Keep this reason{Escape}");
    expect(field).toHaveValue("Keep this reason");
    expect(screen.getByRole("dialog")).toContainElement(field);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("dialog")).toContainElement(field);
    expect(field).toHaveFocus();
    expect(field).toHaveValue("Keep this reason");
    await user.clear(field);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Won’t do…" })).toHaveFocus();
    });
    expect(onVerdict).not.toHaveBeenCalled();
  });
  it("blocks repeated answers and dismissal until the write succeeds", async () => {
    const save = Promise.withResolvers<null>();
    const { user, choose, onVerdict } = setup(vi.fn().mockReturnValue(save.promise));
    await choose("Paused…");
    const field = screen.getByRole("textbox");
    await user.type(field, "Waiting{Enter}{Enter}{Escape}");
    expect(field).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(screen.getByRole("dialog")).toHaveAttribute("aria-busy", "true");
    expect(onVerdict).toHaveBeenCalledExactlyOnceWith(pending, "paused", "Waiting");
    save.resolve(null);
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });
  it("keeps the menu operable after an unsuccessful answer", async () => {
    const { choose, trigger } = setup(vi.fn().mockResolvedValue("Wait for autosave."));
    await choose("Done");
    expect(await screen.findByRole("alert")).toHaveTextContent("Wait for autosave.");
    expect(trigger).toBeEnabled();
  });
  it("shows the unanswered submitted plan without an answer control", () => {
    render(<StatusOverviewItemPreview item={pending} />);
    expect(screen.getByRole("img", { name: "No outcome" })).toBeVisible();
    expect(screen.getByText("Not answered")).toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
