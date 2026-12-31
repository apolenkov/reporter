// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../../i18n/provider";
import { showOnPhone } from "../../../../../shared/hooks/viewport/show-on-phone.test-support";
import type {
  StatusOverviewItem,
  StatusOverviewUnit,
} from "../../../model/status-overview-next-step/status-overview";
import { OverviewRecordContext } from "../../overview-record-context/overview-record-context";
import { StatusOverview } from "../../status-overview/status-overview";
import { item } from "../../status-overview-inline-item-editor/status-overview-item-icons.test-support";
import { model } from "../../status-overview-status-input/status-overview.fixtures";
import { PhoneSavedRecords } from "../phone-saved-records";

beforeEach(() => {
  showOnPhone();
  window.localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function unit(
  name: string,
  items: readonly StatusOverviewItem[] = [],
  overrides: Partial<StatusOverviewUnit> = {},
): StatusOverviewUnit {
  const empty = { availability: "available", items: [] } as const;
  return {
    key: `product:${name}`,
    id: name,
    kind: "product",
    name,
    historical: false,
    status: "on-track",
    stages: [],
    linkedProducts: [],
    columns: {
      lastWeek: empty,
      priorCommitments: empty,
      currentWeek: { availability: "available", items },
      nextWeek: empty,
    },
    ...overrides,
  };
}

function show(
  units: readonly StatusOverviewUnit[],
  props: Partial<Parameters<typeof StatusOverview>[0]> = {},
) {
  const onEditItem = vi.fn();
  const onSetStatus = vi.fn();
  render(
    <StatusOverview
      variant="week-page"
      editable
      model={{ ...model, units }}
      onAddItem={vi.fn()}
      onEditItem={onEditItem}
      onSetStatus={onSetStatus}
      {...props}
    />,
    { wrapper: ({ children }) => <main>{children}</main> },
  );
  return { onEditItem, onSetStatus };
}

const card = (name: string) =>
  screen.getByRole("button", { name: new RegExp(`^Product ?${name}`, "u") });

describe("lead week on a phone", () => {
  it.each(["save", "cancel"])("returns focus to the same phone menu after %s", async (action) => {
    const user = userEvent.setup();
    const duty = unit("Duty", [], {
      key: "activity:Duty",
      kind: "activity",
      activityFields: { titleOverride: null, description: "Waiting", catalogueName: "Duty" },
    });
    show([duty], { activityFieldsEditable: true, onActivityFieldsChange: vi.fn() });
    const opener = screen.getByRole("button", { name: "Actions: Duty" });
    await user.click(opener);
    await user.click(screen.getByRole("menuitem", { name: "Edit the description" }));
    await user.type(await screen.findByTestId("activity-title-Duty"), "New title");
    await user.click(screen.getByTestId(`activity-fields-${action}-Duty`));
    expect(opener).toHaveFocus();
  });

  it("keeps one card open and folds it when another opens", async () => {
    const user = userEvent.setup();
    show([unit("Billing"), unit("Portal")]);
    expect(card("Billing")).toHaveAttribute("aria-expanded", "true");
    expect(card("Portal")).toHaveAttribute("aria-expanded", "false");
    await user.click(card("Portal"));
    expect(card("Billing")).toHaveAttribute("aria-expanded", "false");
    expect(card("Portal")).toHaveAttribute("aria-expanded", "true");
    await user.click(card("Portal"));
    expect(card("Portal")).toHaveAttribute("aria-expanded", "false");
  });

  it("starts a short list's fold at the pressed header when it cannot scroll up", async () => {
    const user = userEvent.setup();
    show([unit("Billing"), unit("Portal")]);
    const button = card("Portal");
    const animate = vi.fn();
    Object.defineProperty(button.closest("article")?.parentElement, "animate", { value: animate });
    vi.spyOn(button, "getBoundingClientRect").mockImplementation(() =>
      DOMRect.fromRect({ y: button.getAttribute("aria-expanded") === "true" ? 185 : 624 }),
    );
    await user.click(button);
    expect(animate).toHaveBeenCalledWith(
      { paddingBlockStart: ["439px", "0px"] },
      expect.anything(),
    );
  });

  it("leaves the folds remembered for a wide screen alone", async () => {
    const user = userEvent.setup();
    show([unit("Billing"), unit("Portal")]);
    await user.click(card("Portal"));
    expect(
      window.localStorage.getItem(`weeklyreport:week-collapsed:${window.location.pathname}`),
    ).toBeNull();
  });

  it("opens the record from its text and shows the status without a control", async () => {
    const user = userEvent.setup();
    const record: StatusOverviewItem = { ...item, workflowStatus: "paused", priorityRank: 1 };
    const { onEditItem, onSetStatus } = show([unit("Billing", [record])]);
    const row = screen.getByRole("button", { name: /^(?!Actions).*Original text/u });
    const status = screen.getByText(/Paused · Priority/u);
    expect(status).toBeVisible();
    expect(row).toHaveAttribute("data-priority", "true");
    expect(row).not.toContainElement(status); // the status is outside the button's text
    const describedBy = row.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    const description = document.getElementById(describedBy?.split(" ")[0] ?? "");
    expect(description).toHaveAttribute("data-record-status");
    expect(row.nextElementSibling).toBe(description); // and it is the visible line right below
    expect(description).toContainElement(status);
    expect(row).toHaveAccessibleName("Original text: Edit text, This week");
    expect(row).toHaveAccessibleDescription(/Paused · Priority/u);
    await user.click(row);
    expect(onEditItem).toHaveBeenCalledWith(record.editTarget);
    expect(onSetStatus).not.toHaveBeenCalled();
  });

  it("names each stage once alongside the record and keeps the status description", () => {
    const record = { ...item, stageNames: ["Development", "Testing", "Development"] };
    show([unit("Billing", [record])]);
    const row = screen.getByRole("button", { name: /^Original text:/u });
    expect(within(row).getByLabelText("Stage: Development")).toBeVisible();
    expect(within(row).getByLabelText("Stage: Testing")).toBeVisible();
    expect(within(row).queryByRole("img")).toBeNull();
    expect(row).toHaveAccessibleDescription("In progress Development, Testing");
  });

  it("toggles the stage legend below editable cards on a phone", async () => {
    const user = userEvent.setup();
    show([unit("Billing", [item])]);
    const key = screen.getByRole("button", { name: "Stage legend" });
    expect(key).toHaveAttribute("aria-expanded", "false");
    await user.click(key);
    expect(screen.getByRole("group", { name: "Stage legend" })).toBeVisible();
    await user.click(key);
    expect(screen.queryByRole("group", { name: "Stage legend" })).toBeNull();
  });

  it("does not mark a comma in a title as a priority", () => {
    show([unit("Billing", [{ ...item, text: "Record, Priority review", priorityRank: null }])]);
    const row = screen.getByRole("button", { name: /^Record, Priority review:/u });
    expect(row).not.toHaveAttribute("data-priority");
  });

  it("lists actions behind the dots and no second way to the status", async () => {
    const user = userEvent.setup();
    const { onEditItem } = show([unit("Billing", [item])]);
    await user.click(screen.getByRole("button", { name: "Actions: Original text" }));
    expect(screen.queryByRole("menuitemradio")).toBeNull();
    expect(screen.queryByRole("menuitem", { name: "History" })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: /Done|In progress/u })).toBeNull();
    await user.click(screen.getByRole("menuitem", { name: "Edit" }));
    expect(onEditItem).toHaveBeenCalledTimes(1);
    expect(onEditItem).toHaveBeenCalledWith(item.editTarget);
  });

  it("opens history from the only menu of a read-only record and returns focus", async () => {
    const user = userEvent.setup();
    const state = {
      type: "current",
      workflowStatus: "in_progress",
      pausedReason: null,
      nextStepText: null,
      text: item.text,
    } as const;
    const record: StatusOverviewItem = {
      ...item,
      editTarget: null,
      outcomeHistory: [
        {
          id: "event-1",
          stableId: "stable-1",
          outcome: "done",
          reason: null,
          actorId: "lead-1",
          actorName: "Lead",
          occurredAt: "2026-09-05T12:00:00.000Z",
          beforeState: state,
          afterState: { ...state, workflowStatus: "done" },
          reversesEventId: null,
        },
      ],
    };
    show([unit("Billing", [record])]);
    const dots = screen.getByRole("button", { name: "Actions: Original text" });
    expect(screen.queryByRole("button", { name: /History/u })).toBeNull();
    await user.click(dots);
    await user.click(screen.getByRole("menuitem", { name: "History" }));
    const dialog = await screen.findByRole("dialog", { name: "History" });
    expect(within(dialog).getByRole("listitem")).toHaveTextContent("Lead");
    expect(screen.queryByRole("menu")).toBeNull();
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(dots).toHaveFocus();
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("opens the actions menu from the keyboard and Escape gives the focus back", async () => {
    const user = userEvent.setup();
    const { onEditItem, onSetStatus } = show([unit("Billing", [item])]);
    const dots = screen.getByRole("button", { name: "Actions: Original text" });
    dots.focus();
    expect(dots).toHaveFocus();
    await user.keyboard("{Enter}");
    const main = screen.getByRole("main");
    expect(within(main).getByRole("button", { name: "Actions: Original text" })).toBe(dots);
    expect(within(main).getByRole("menuitem", { name: "Edit" })).toBeVisible();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menuitem")).toBeNull();
    expect(dots).toHaveAttribute("aria-expanded", "false");
    expect(dots).toHaveFocus(); // the menu gives the focus back itself, nobody steers it
    expect(onEditItem).not.toHaveBeenCalled();
    expect(onSetStatus).not.toHaveBeenCalled();
    const row = screen.getByRole("button", { name: /^(?!Actions).*Original text/u });
    expect(row).toHaveAttribute("aria-expanded", "false"); // and the editor stayed closed
  });

  it("confirms the carried status in one press", async () => {
    const user = userEvent.setup();
    const onConfirmItem = vi.fn();
    const record: StatusOverviewItem = { ...item, needsConfirmation: true };
    show([unit("Billing", [record])], { onConfirmItem });
    await user.click(screen.getByRole("button", { name: "Actions: Original text" }));
    await user.click(screen.getByRole("menuitem", { name: /^Keep: / }));
    expect(onConfirmItem).toHaveBeenCalledWith(record);
  });

  it.each([
    {
      locale: "ru",
      blocked: "Риск · Заблокировано",
      atRisk: "Риск · Под риском",
      decision: "Решение",
    },
    { locale: "en", blocked: "Risk · Blocked", atRisk: "Risk · At risk", decision: "Decision" },
  ] as const)("labels saved records in $locale", ({ locale, blocked, atRisk, decision }) => {
    const billing = unit("Billing", [], {
      records: [
        { key: "r1", kind: "risk", text: "Access", severity: "blocked", details: [] },
        { key: "r2", kind: "risk", text: "Delay", severity: "at-risk", details: [] },
        { key: "d1", kind: "decision", text: "Approve", details: [] },
      ],
    });
    render(
      <I18nProvider initialLocale={locale}>
        <PhoneSavedRecords unit={billing} />
      </I18nProvider>,
    );
    expect(screen.getByRole("button", { name: /^Access/u })).toHaveTextContent(blocked);
    expect(screen.getByRole("button", { name: /^Delay/u })).toHaveTextContent(atRisk);
    expect(screen.getByRole("button", { name: /^Approve/u })).toHaveTextContent(decision);
  });

  it("asks before a risk is deleted", async () => {
    const user = userEvent.setup();
    const deleteRecord = vi.fn();
    const risk = { key: "r1", kind: "risk", text: "Late", stableId: "r1", details: [] } as const;
    render(
      <OverviewRecordContext.Provider
        value={{ active: null, submitted: false, deleteRecord, editRecord: vi.fn() }}
      >
        <StatusOverview
          variant="week-page"
          editable
          model={{ ...model, units: [unit("Billing", [], { records: [risk] })] }}
          onAddRecord={vi.fn()}
        />
      </OverviewRecordContext.Provider>,
    );
    await user.click(screen.getByRole("button", { name: "Actions: Late" }));
    await user.click(screen.getByRole("menuitem", { name: "Delete" }));
    expect(deleteRecord).not.toHaveBeenCalled();
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete" }),
    );
    expect(deleteRecord).toHaveBeenCalledExactlyOnceWith("risk", "r1");
  });
});

it("names the complete blocking risk in the menu and returns focus to its trigger", async () => {
  const user = userEvent.setup();
  const row = unit("Billing", [], { status: "blocked" });
  const risk = {
    id: "1",
    severity: "blocked",
    description: "Access denied",
    impact: "Delay",
    mitigation: "Restore access",
    locations: [],
  } as const;
  const risks = [
    { ...risk, id: "2", description: "Incomplete", mitigation: " " },
    { ...risk, id: "3", description: "Lesser risk", severity: "at-risk" },
    risk,
  ] as const;
  show([row], {
    health: {
      units: [{ ...row, risks, missingStages: [], unbackedMark: null }],
      blocked: 1,
      atRisk: 0,
      missing: 0,
      marked: 0,
      total: 1,
    },
  });
  const trigger = screen.getByRole("button", { name: "Actions: Billing" });
  await user.click(trigger);
  expect(within(await screen.findByRole("menu")).getByText("Reason — Access denied")).toBeVisible();
  await user.keyboard("{Escape}");
  expect(trigger).toHaveFocus();
});
