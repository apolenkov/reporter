import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { OverviewRecordContext } from "../overview-record-context/overview-record-context";
import {
  item,
  nextItem,
  previousItem,
} from "../status-overview-inline-item-editor/status-overview-item-icons.test-support";
import { StatusOverviewItemPreview } from "../status-overview-item-metadata/status-overview-item-preview";
import { model } from "../status-overview-status-input/status-overview.fixtures";
import { OverviewLayoutContext } from "../week-page/overview-layout-context";
import { StatusOverviewUnitRow } from "./status-overview-row";
import { hasInlineIssue } from "./status-overview-unit-row-parts";

it("opens from the stage in the text button and reserves a decorative pencil", async () => {
  const edit = vi.fn();
  render(
    <StatusOverviewItemPreview
      item={item}
      onEditItem={edit}
      ownedStages={["Development", "Testing"]}
    />,
  );
  const text = screen.getByRole("button", {
    name: "Original text: Edit text, This week",
  });
  await userEvent.click(within(text).getByRole("img", { name: "Stage: Development" }));
  expect(edit).toHaveBeenCalledWith(item.editTarget);
  expect(text.querySelector(".lucide-pencil")).toHaveAttribute("aria-hidden", "true");
  expect(screen.queryByRole("button", { name: /discussion/i })).toBeNull();
});
it("tabs from a weekly title to its fixed status menu and floating pencil", async () => {
  const user = userEvent.setup();
  render(
    <OverviewLayoutContext.Provider value="week-page">
      <StatusOverviewItemPreview item={item} onEditItem={vi.fn()} onSetStatus={vi.fn()} />
    </OverviewLayoutContext.Provider>,
  );
  expect(
    document.querySelectorAll('.overview-status-buttons button[aria-haspopup="menu"]'),
  ).toHaveLength(1);
  expect(screen.getByRole("button", { name: "All statuses: Original text" })).toHaveAttribute(
    "data-overview-status-action",
  );
  const title = screen.getByRole("button", { name: /Edit text,/ });
  title.focus();
  for (const name of ["All statuses", "Edit details"]) {
    await user.tab();
    expect(screen.getByRole("button", { name: `${name}: Original text` })).toHaveFocus();
  }
  expect(document.activeElement).toHaveAttribute("data-overview-detail-action");
});

it("keeps the week plan marker separate from its floating pencil", () => {
  render(
    <OverviewLayoutContext.Provider value="week-page">
      <StatusOverviewItemPreview item={nextItem} onEditItem={vi.fn()} />
    </OverviewLayoutContext.Provider>,
  );
  const pencil = screen.getByRole("button", { name: /Edit details/ });
  expect(pencil.closest(".week-record-tools")).toBeInTheDocument();
  expect(document.querySelectorAll(".week-record-actions [data-week-static-status]")).toHaveLength(
    1,
  );
});

it("shows no status on a Next week plan", () => {
  render(<StatusOverviewItemPreview item={nextItem} onSetStatus={vi.fn()} />);
  expect(screen.queryByRole("button", { name: /status/i })).toBeNull();
});
it("answers a frozen plan with an individual verdict", async () => {
  const verdict = vi.fn().mockResolvedValue(null);
  const prior = { ...previousItem, verdict: "pending" as const };
  const original = JSON.stringify(prior);
  render(<StatusOverviewItemPreview item={prior} onVerdict={verdict} />);
  expect(screen.getAllByRole("button").map((node) => node.textContent)).toEqual([
    "Done",
    "Continue this week",
    "Move to next week",
    "Paused…",
    "Won’t do…",
  ]);
  await userEvent.click(screen.getByRole("button", { name: "Done" }));
  expect(verdict).toHaveBeenCalledWith(prior, "done", undefined);
  expect(JSON.stringify(prior)).toBe(original);
});

const [unit] = model.units;
if (!unit) throw new Error("Expected the fixture unit");

it("hides the unfinished-record reason inline only on a card that offers the edit", () => {
  // A card open for editing and one the page never closed both show the record
  // pencil in SavedRecordActions, so the open header may stay quiet about them.
  expect(hasInlineIssue("finish-risk:item-1", { unit, editable: true })).toBe(true);
  expect(hasInlineIssue("finish-risk:item-1", { unit, editable: undefined })).toBe(true);
  // A card closed for editing renders no pencil, so the header keeps the reason.
  expect(hasInlineIssue("finish-risk:item-1", { unit, editable: false })).toBe(false);
  expect(
    hasInlineIssue("finish-risk:item-1", { unit: { ...unit, historical: true }, editable: true }),
  ).toBe(false);
});

it.each([true, false, undefined] as const)(
  "keeps a nested-field reason in the header whatever editability the card has: %s",
  (editable) => {
    expect(hasInlineIssue("finish-risk:item-1/mitigation", { unit, editable })).toBe(false);
  },
);

it.each([true, false, undefined] as const)(
  "names a carried row to confirm whatever editability the card has: %s",
  (editable) => {
    expect(hasInlineIssue("confirm:current:item-1", { unit, editable })).toBe(true);
  },
);

it("keeps the add: rule independent of editability", () => {
  const focus = `add:${unit.key}`;
  const editing = { unit, onAddItem: vi.fn(), editable: true as const };
  expect(hasInlineIssue(focus, editing)).toBe(true);
  expect(hasInlineIssue(focus, { ...editing, editable: false })).toBe(true);
  expect(hasInlineIssue(focus, { ...editing, unit: { ...unit, historical: true } })).toBe(false);
  expect(hasInlineIssue(focus, { unit, editable: true })).toBe(false);
});

const risk = {
  key: "risk:item-1",
  recordId: "item-1",
  stableId: "item-1",
  kind: "risk" as const,
  text: "Vendor slips the release",
  // A real unfinished risk: its mitigation is still missing.
  details: [["Impact", "The release date moves"]] as const,
};

const renderWeekCard = (editable: boolean) => {
  const editRecord = vi.fn();
  render(
    <OverviewLayoutContext.Provider value="week-page">
      <OverviewRecordContext.Provider
        value={{
          active: null,
          submitted: false,
          blockingIssues: [{ overviewFocus: `finish-${risk.key}` }],
          editRecord,
        }}
      >
        <StatusOverviewUnitRow
          unit={{ ...unit, records: [risk] }}
          rows={[]}
          editable={editable}
          panelId="panel"
          healthPanelId="health"
          healthExpanded={false}
          onInspect={vi.fn()}
          onCloseHealth={vi.fn()}
        />
      </OverviewRecordContext.Provider>
    </OverviewLayoutContext.Provider>,
  );
  return { header: screen.getByTestId("week-header"), editRecord };
};

it("names the unfinished risk in the header of an open card closed for editing", () => {
  const { header } = renderWeekCard(false);
  // The card renders no record pencil, so the header alone keeps the reason visible.
  expect(within(header).getByText("A record is unfinished")).toBeVisible();
  expect(within(header).getByRole("button", { name: "1 risk" })).toBeVisible();
  expect(within(header).queryByText("No risks")).toBeNull();
  expect(screen.queryByRole("button", { name: /^Edit risk/ })).toBeNull();
});

it("leaves the reason to the record line when the open card offers the edit", async () => {
  const { header, editRecord } = renderWeekCard(true);
  const pencil = screen.getByRole("button", { name: "Edit risk: Vendor slips the release" });
  expect(pencil).toHaveAttribute("data-overview-focus", "finish-risk:item-1");
  await userEvent.click(pencil);
  expect(editRecord).toHaveBeenCalledWith("risk", "item-1");
  // The pencil and its Incomplete badge carry the reason, so the header stays quiet.
  expect(within(header).queryByText("A record is unfinished")).toBeNull();
  expect(within(header).getByText("1 risk")).toBeInTheDocument();
  expect(screen.getAllByText("Incomplete")).toHaveLength(1);
  // Folding the card makes that record line screen-invisible, so the header
  // must take the same finish-* reason back — the `collapsed` arm of useCardIssues.
  await userEvent.click(screen.getByRole("button", { name: "Collapse Incident duty" }));
  expect(pencil.closest("[inert]")).not.toBeNull();
  expect(within(header).getByText("A record is unfinished")).toBeVisible();
});
