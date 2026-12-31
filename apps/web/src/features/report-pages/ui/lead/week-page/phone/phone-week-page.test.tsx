// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { showOnPhone } from "../../../../../../shared/hooks/viewport/show-on-phone.test-support";
import { LeadForm } from "../../shell/lead-form-unfinished-save/lead-form";
import {
  answerField,
  CARRY_ITEM,
  choose,
  serverSortedSaveDraft,
} from "../../shell/tests/guided-carry.fixtures";
import { REPORT_ID, Wrapper } from "../../shell/tests/lead-status-overview.fixtures";
import * as phoneHeader from "./phone-week-header";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

beforeEach(showOnPhone);
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function openPage(props: Omit<Parameters<typeof Wrapper>[0], "children"> = {}) {
  render(
    <Wrapper {...props}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  return screen.findByTestId("lead-week-actions");
}

describe("lead week page on a phone", () => {
  it("opens on this week's field while the last week still waits for answers", async () => {
    await openPage({ predecessorItem: CARRY_ITEM });
    expect(await screen.findByTestId("status-overview")).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^Last week/u })).toHaveTextContent("1");
    });
    expect(screen.queryByTestId("guided-carry-step")).toBeNull();
  });

  it("leaves room for each add button and the following card", async () => {
    await openPage();
    const [card] = await screen.findAllByRole("article");
    if (!card) throw new Error("Expected an open card");
    for (const week of ["this week", "next week"]) {
      const button = within(card).getByRole("button", { name: `Add an entry, ${week}` });
      expect(button).toHaveClass("size-11");
      expect(button.parentElement?.querySelector("textarea")).toHaveClass("pr-13");
    }
    expect(card).toHaveClass("mb-4");
    expect(card).not.toHaveClass("max-md:mb-2");
  });

  it("keeps the state line and one named button in the bar", async () => {
    const bar = await openPage();
    expect(within(bar).getAllByRole("button")).toHaveLength(1);
    expect(within(bar).getByRole("button", { name: "Next → Review" })).toBeEnabled();
    expect(within(bar).getByRole("status")).toHaveTextContent("All changes saved");
  });

  it("opens review with blockers above the preview and one submit button", async () => {
    const user = userEvent.setup();
    await openPage();
    await user.click(screen.getByRole("button", { name: "Next → Review" }));
    const review = await screen.findByTestId("guided-preview-step");
    const readiness = document.getElementById("overview-readiness");
    const [card] = within(review).getAllByRole("article");
    if (!readiness || !card) throw new Error("Expected the readiness list and a card");
    expect(readiness.compareDocumentPosition(card)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    const bar = screen.getByTestId("lead-week-actions");
    expect(within(bar).getByRole("button")).toHaveAccessibleName("Submit report");
    expect(screen.getAllByRole("button", { name: /submit/iu })).toHaveLength(1);
  });

  it("opens the weeks and the rare actions from the name of the week", async () => {
    const user = userEvent.setup();
    await openPage();
    await user.click(within(screen.getByRole("heading", { level: 1 })).getByRole("button"));
    const sheet = await screen.findByRole("dialog", { name: "Week" });
    expect(within(sheet).getByRole("list", { name: "Reporting period" })).toBeInTheDocument();
    for (const name of ["Report", "Slides"]) {
      const link = within(sheet).getByRole("link", { name });
      expect(link).toBeVisible();
      expect(within(link).getByText(name)).not.toHaveClass("sr-only");
      expect(link.parentElement).toHaveClass("w-full", "grid-cols-2");
    }
    const backdrop = document.querySelector('[data-slot="sheet-overlay"]');
    expect(backdrop).not.toBeNull();
    expect(backdrop).toHaveAttribute("aria-hidden", "true");
    expect(sheet.contains(backdrop)).toBe(false);
    await user.click(within(sheet).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog", { name: "Week" })).toBeNull();
    expect(document.querySelector('[data-slot="sheet-overlay"]')).toBeNull();
  });

  it("says where a submitted report stands and offers the way back in the bar", async () => {
    const bar = await openPage({ submitted: true });
    expect(within(bar).getByTestId("lead-report-status-line")).toHaveTextContent(/Submitted/u);
    expect(within(bar).queryByRole("button", { name: "Submit report" })).toBeNull();
    expect(within(bar).getAllByRole("button")).toHaveLength(1);
  });

  it("uses the visible date once as the button name when history is empty", async () => {
    await openPage();
    const title = within(screen.getByRole("heading", { level: 1 })).getByRole("button");
    expect(title).toHaveAccessibleName("Aug 31–Sep 6");
    expect(title).not.toHaveAttribute("aria-label");
    expect(title.textContent).toBe("Aug 31–Sep 6");
  });

  it("opens the week picker from the keyboard and leaves it with Escape", async () => {
    const user = userEvent.setup();
    await openPage();
    const title = within(screen.getByRole("heading", { level: 1 })).getByRole("button");
    title.focus();
    expect(title).toHaveFocus();
    await user.keyboard("{Enter}");
    const sheet = await screen.findByRole("dialog", { name: "Week" });
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(sheet.isConnected).toBe(false);
      expect(title).toHaveFocus();
    });
  });

  it("keeps both week counters while review shows its blocker count", async () => {
    const user = userEvent.setup();
    await openPage();
    const review = screen.getByRole("button", { name: /^Review/u });
    const write = screen.getByRole("button", { name: /^This and next/u });
    expect(write).toHaveAccessibleDescription(/·/u);
    await user.click(screen.getByRole("button", { name: "Next → Review" }));
    await screen.findByTestId("guided-preview-step");
    await waitFor(() => {
      expect(review).toHaveTextContent(/[1-9]/u);
    });
  });
});

describe("compact week range in the phone header", () => {
  const now = new Date("2026-12-23T12:00:00.000Z");

  it("counts the seven days in the locale of the reader", () => {
    const start = new Date("2026-08-24T00:00:00.000Z");
    expect(phoneHeader.formatCompactWeekRange(start, "en", now)).toBe("8/24 – 8/30");
    expect(phoneHeader.formatCompactWeekRange(start, "ru", now)).toContain("24.08");
  });

  it("keeps a week across the new year short when one end is current", () => {
    const start = new Date("2025-12-29T00:00:00.000Z");
    expect(phoneHeader.formatCompactWeekRange(start, "en", now)).toBe("12/29 – 1/4");
  });

  it("puts the year on a week that sits in another year throughout", () => {
    const start = new Date("2025-03-03T00:00:00.000Z");
    expect(phoneHeader.formatCompactWeekRange(start, "en", now)).toBe("3/3/25 – 3/9/25");
  });

  it("gives nothing for an invalid start, so the caption of the week stands", () => {
    expect(phoneHeader.formatCompactWeekRange(new Date("unknown"), "en", now)).toBe("");
  });
});

it("keeps the failed Last week answer visible and retries it without a primary action", async () => {
  const user = userEvent.setup();
  const saveDraft = vi.fn(serverSortedSaveDraft()).mockRejectedValueOnce(new Error("Unavailable"));
  await openPage({
    predecessorItem: CARRY_ITEM,
    additionalItems: [{ ...CARRY_ITEM, id: crypto.randomUUID(), carriedOver: true }],
    saveDraft,
  });
  await user.click(screen.getByRole("button", { name: /^Last week/u }));
  await screen.findByTestId("guided-carry-step");
  await waitFor(() => {
    expect(answerField(CARRY_ITEM.text)).toBeEnabled();
  });
  await choose(user, answerField(CARRY_ITEM.text), "Done");
  await waitFor(() => {
    expect(saveDraft).toHaveBeenCalledOnce();
  });
  const retry = await screen.findByRole("button", { name: "Retry save" });
  const status = screen.getByTestId("overview-save-state");
  expect(status).toHaveTextContent("Some changes are not saved");
  expect.soft(status).toHaveClass("text-[var(--color-destructive)]");
  expect(screen.queryByTestId("lead-completion-submit")).toBeNull();
  await user.click(retry);
  await screen.findByTestId("guided-carried-summary");
  expect(saveDraft).toHaveBeenCalledTimes(2);
});

it.each([true, false])("keeps Tab in Week (shift=%s)", async (shift) => {
  const user = userEvent.setup();
  await openPage();
  within(screen.getByRole("heading", { level: 1 }))
    .getByRole("button")
    .focus();
  await user.keyboard("{Enter}");
  const sheet = await screen.findByRole("dialog", { name: "Week" });
  const close = within(sheet).getByRole("button", { name: "Close" });
  if (!shift) close.focus();
  await user.tab({ shift });
  expect(sheet.contains(document.activeElement)).toBe(true);
  if (shift) expect(close).toHaveFocus();
  else expect(close).not.toHaveFocus();
});

it.each(["Risk", "Decision"])("uses the phone heading to close a new %s", async (kind) => {
  const user = userEvent.setup();
  await openPage({ inputProvider: true });
  await user.click(await screen.findByRole("button", { name: "Actions: Payments" }));
  await user.click(await screen.findByRole("menuitem", { name: `Add a ${kind.toLowerCase()}` }));
  const name = `New ${kind.toLowerCase()}`;
  const dialog = await screen.findByRole("dialog", { name });
  expect(dialog.querySelector("[data-phone-heading]")).toHaveTextContent(name);
  expect(within(dialog).getByText("Payments")).toBeVisible();
  const cancel = within(dialog).getByRole("button", { name: "Cancel" });
  const save = within(dialog).getByRole("button", { name: "Save" });
  const fields = dialog.querySelector(":scope > form > div:has(textarea)");
  expect(fields).toHaveClass("overflow-y-auto");
  expect(dialog).toHaveClass("[&>form>div:has(textarea)]:flex-1");
  const dismiss = ".lead-item-actions>button[type=button]";
  const submit = ".lead-item-actions>button[type=submit]";
  expect(Array.from(dialog.querySelectorAll(dismiss))).toEqual([cancel]);
  expect(Array.from(dialog.querySelectorAll(submit))).toEqual([save]);
  expect(dialog).toHaveClass(`[&_${dismiss}]:hidden`, `[&_${submit}]:w-full`);
  await user.click(within(dialog).getByRole("button", { name: "Close" }));
  expect(screen.queryByRole("dialog", { name })).toBeNull();
});

it.each(["retry", "undo", "pending"])(
  "keeps %s without a primary or save status",
  async (action) => {
    const Header = phoneHeader.PhoneWeekHeader;
    vi.spyOn(phoneHeader, "PhoneWeekHeader").mockImplementation((props) => (
      <Header
        {...props}
        primary={null}
        saveStatus={undefined}
        pendingInput={action === "pending"}
        retry={action === "retry" ? <button type="button">Retry</button> : null}
        undo={action === "undo" ? <button type="button">Undo</button> : null}
      />
    ));
    const bar = await openPage();
    if (action === "pending") expect(within(bar).getByText("Save your edit")).toBeVisible();
    else expect(within(bar).getByRole("button")).toHaveTextContent(new RegExp(action, "iu"));
  },
);
