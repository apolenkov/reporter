import { QueryClient } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { I18nProvider } from "../../../../../../i18n/provider";
import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import {
  ACTIVITY_ID,
  echoSaveDraft,
  PREDECESSOR_REPORT_ID,
  REPORT_ID,
  Wrapper,
} from "../tests/lead-status-overview.fixtures";
vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

it("keeps weekly fields mounted when Submit is pressed", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper withActivity>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await user.click(await screen.findByTestId(`activity-fields-edit-${ACTIVITY_ID}`));
  const title = screen.getByTestId(`activity-title-${ACTIVITY_ID}`);
  await user.clear(title);
  await user.type(title, "Pending title");
  await user.click(screen.getByTestId("lead-completion-submit"));
  expect(screen.queryByTestId("guided-preview-step")).toBeNull();
  expect(title).toBeVisible();
  expect(title).toHaveValue("Pending title");
  expect(screen.getByTestId("overview-save-state")).toHaveTextContent(/unsaved change/i);
});

it("opens a folded card when clarifying a record", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper currentCarriedOver>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await screen.findByRole("navigation", { name: "Weekly report steps" });
  await user.click(screen.getByRole("button", { name: "Collapse Payments" }));
  await user.click(screen.getByRole("button", { name: "Review" }));
  const preview = await screen.findByTestId("guided-preview-step");
  await user.click(within(preview).getByRole("button", { name: "Clarify: Current work" }));
  expect(screen.getByRole("button", { name: "Collapse Payments" })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  const record = screen.getByRole("dialog", { name: "Item" });
  expect(within(record).getByRole("textbox", { name: "Item text" })).toHaveValue("Current work");
});

const fieldName = "Add what happened — Payments, This week";
const nextName = "Plan something — Payments, Next week";
const block = "Current work\nMore work";
const invalid = `  First line  \n\n${"X".repeat(501)}`;
function paste(field: HTMLElement, text = block) {
  field.focus();
  fireEvent.paste(field, { clipboardData: { getData: () => text } });
}
function showWeek(saveDraft = echoSaveDraft()) {
  render(
    <Wrapper inputProvider withActivity saveDraft={saveDraft}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  return userEvent.setup();
}
function unloadBlocked() {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}
async function summary() {
  const title = await screen.findByText("Added 3, 2 already existed");
  const panel = title.closest<HTMLElement>('[role="status"]');
  if (!panel) throw new Error("Missing paste summary");
  return within(panel);
}
it("adds repeats in one save, preserves focus and undoes just this paste", async () => {
  const save = echoSaveDraft();
  const user = showWeek(save);
  const field = await screen.findByRole("textbox", { name: fieldName });
  paste(field, `${block}\nmore WORK`);
  const notice = await summary();
  expect(save).toHaveBeenCalledOnce();
  expect(screen.getByRole("textbox", { name: fieldName })).toBe(field);
  expect(field).toHaveFocus();
  expect(screen.getAllByText("Current work")).toHaveLength(2);
  expect(unloadBlocked()).toBe(false);
  await user.click(notice.getByRole("button", { name: "Undo" }));
  await waitFor(() => {
    expect(screen.queryByText("More work")).toBeNull();
  });
  expect(screen.getByText("Current work")).toBeVisible();
  expect(save).toHaveBeenCalledTimes(2);
});
it("removes just the new matching identities and can undo removal", async () => {
  const save = echoSaveDraft();
  const user = showWeek(save);
  paste(await screen.findByRole("textbox", { name: fieldName }), `${block}\nmore WORK`);
  await user.click((await summary()).getByRole("button", { name: "Remove duplicates" }));
  await waitFor(() => {
    expect(save).toHaveBeenCalledTimes(2);
  });
  expect(screen.getByText("More work")).toBeVisible();
  expect(screen.queryByText("more WORK")).toBeNull();
  const originals = save.mock.calls[0]?.[1].items;
  const written = save.mock.calls[1]?.[0] as { items: { stableId: string }[] };
  for (const row of originals ?? [])
    expect(written.items.some((item) => item.stableId === row.stableId)).toBe(true);
  await user.click(await screen.findByTestId("overview-undo-btn"));
  expect(await screen.findByText("more WORK")).toBeVisible();
  expect(screen.getAllByText("Current work")).toHaveLength(2);
});
it.each(["pencil", "weekly fields", "other draft"])(
  "keeps a pasted list through %s",
  async (action) => {
    const user = showWeek();
    paste(await screen.findByRole("textbox", { name: fieldName }));
    await screen.findByText("Added 2, 1 already existed");
    if (action === "pencil")
      await user.click(screen.getByRole("button", { name: "More work: Edit text, This week" }));
    if (action === "weekly fields")
      await user.click(screen.getByTestId(`activity-fields-edit-${ACTIVITY_ID}`));
    if (action === "other draft")
      await user.type(screen.getByRole("textbox", { name: nextName }), "X");
    expect(screen.getByText("More work")).toBeVisible();
  },
);
it("preserves a blocked paste separately from the next week draft", async () => {
  const save = echoSaveDraft();
  const user = showWeek(save);
  await user.type(await screen.findByRole("textbox", { name: nextName }), "X");
  const field = screen.getByRole("textbox", { name: fieldName });
  expect(field).not.toHaveAttribute("readonly");
  paste(field);
  expect(field).toHaveValue(block);
  expect(screen.getByDisplayValue("X")).toBeVisible();
  expect(save).not.toHaveBeenCalled();
});
it("keeps raw blank lines and spacing on validation failure and guards refresh", async () => {
  const save = echoSaveDraft();
  showWeek(save);
  const field = await screen.findByRole("textbox", { name: fieldName });
  paste(field, invalid);
  await waitFor(() => {
    expect(field).toHaveValue(invalid);
  });
  expect(save).not.toHaveBeenCalled();
  expect(unloadBlocked()).toBe(true);
  fireEvent.change(field, { target: { value: "" } });
  expect(unloadBlocked()).toBe(false);
});
it("keeps both source texts during network failure and a concurrent refusal", async () => {
  const save = echoSaveDraft().mockRejectedValue(new Error("offline"));
  showWeek(save);
  const field = await screen.findByRole("textbox", { name: fieldName });
  paste(field);
  await waitFor(() => {
    expect(save).toHaveBeenCalledOnce();
  });
  const next = screen.getByRole("textbox", { name: nextName });
  paste(next, "Plan A\nPlan B");
  await waitFor(() => {
    expect(next).toHaveValue("Plan A\nPlan B");
  });
  expect(field).toHaveValue(block);
  expect(unloadBlocked()).toBe(true);
  expect(save).toHaveBeenCalledOnce();
});
function page(reportId: string | null, unassigned = false) {
  return (
    <Wrapper inputProvider reportId={reportId ?? REPORT_ID} unassigned={unassigned}>
      {reportId && <LeadForm key={reportId} reportId={reportId} mode="overview" />}
    </Wrapper>
  );
}
it("keeps unsaved lines across leaving and returning, scoped to their report", async () => {
  const view = render(page(REPORT_ID));
  paste(await screen.findByRole("textbox", { name: fieldName }), invalid);
  view.rerender(page(null));
  expect(unloadBlocked()).toBe(true);
  view.rerender(page(PREDECESSOR_REPORT_ID));
  expect(await screen.findByRole("textbox", { name: fieldName })).toHaveValue("");
  view.rerender(page(REPORT_ID));
  expect(await screen.findByRole("textbox", { name: fieldName })).toHaveValue(invalid);
});
it("keeps text available for copying after refresh removes the product", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const content = (unassigned: boolean) => (
    <Wrapper inputProvider client={client} unassigned={unassigned}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>
  );
  const view = render(content(false));
  paste(await screen.findByRole("textbox", { name: fieldName }), invalid);
  view.rerender(content(true));
  await act(async () => {
    await client.refetchQueries();
  });
  await screen.findByText("No products or activities are assigned to you");
  expect(screen.getByRole("textbox")).toHaveValue(invalid);
  expect(unloadBlocked()).toBe(true);
});

it("retries the same request after a lost response without duplicating the batch", async () => {
  const save = echoSaveDraft().mockRejectedValueOnce(new Error("offline"));
  const user = showWeek(save);
  const field = await screen.findByRole("textbox", { name: fieldName });
  paste(field);
  const retry = await screen.findByRole("button", { name: "Retry save" });
  expect(field).toHaveValue(block);
  await user.click(retry);
  await screen.findByText("Added 2, 1 already existed");
  expect(save).toHaveBeenCalledTimes(2);
  expect(save.mock.calls[1]?.[0]).toEqual(save.mock.calls[0]?.[0]);
  expect(field).toHaveValue("");
  expect(screen.getByText("More work")).toBeVisible();
});

it("refuses a stale duplicate removal after the lead edits a pasted line", async () => {
  const save = echoSaveDraft();
  const user = showWeek(save);
  paste(await screen.findByRole("textbox", { name: fieldName }), `${block}\nmore WORK`);
  const notice = await summary();
  await user.click(screen.getByRole("button", { name: /^more WORK: Edit text, This week$/u }));
  const inline = screen.getByRole("textbox", { name: "Edit item text" });
  await user.type(inline, " changed{Enter}");
  await waitFor(() => {
    expect(save).toHaveBeenCalledTimes(2);
  });
  await user.click(notice.getByRole("button", { name: "Remove duplicates" }));
  expect(screen.getByText("more WORK changed")).toBeVisible();
  expect(save).toHaveBeenCalledTimes(2);
});

it("localizes the same-field duplicate actions in Russian", async () => {
  render(
    <I18nProvider initialLocale="ru">
      <Wrapper inputProvider>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>
    </I18nProvider>,
  );
  const field = await screen.findByRole("textbox", { name: /На этой неделе.*Payments/ });
  paste(field);
  expect(await screen.findByText("Добавлено 2, уже было 1")).toBeVisible();
  expect(screen.getByRole("button", { name: "Убрать повторы" })).toBeVisible();
});
