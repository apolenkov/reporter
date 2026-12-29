import { QueryClient } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { toast } from "sonner";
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

it("retains weekly fields on review", async () => {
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
  await user.click(
    within(preview).getByRole("button", {
      name: "Review status of carried-over work “Current work” in the editor",
    }),
  );
  expect(screen.getByRole("button", { name: "Collapse Payments", hidden: true })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  const record = screen.getByRole("dialog", { name: "Item" });
  expect(within(record).getByRole("textbox", { name: /^Description/ })).toHaveValue("Current work");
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
  const success = vi.spyOn(toast, "success");
  paste(field, `${block}\nmore WORK`);
  const notice = await summary();
  expect(screen.queryByTestId("overview-undo-btn")).toBeNull();
  expect(success).not.toHaveBeenCalledWith("Added 3 items from paste.", expect.anything());
  success.mockRestore();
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
it("removes only new matches without header Undo", async () => {
  const save = echoSaveDraft();
  const user = showWeek(save);
  paste(await screen.findByRole("textbox", { name: fieldName }), `${block}\nmore WORK`);
  await user.click((await summary()).getByRole("button", { name: "Remove duplicates" }));
  await waitFor(() => {
    expect(save).toHaveBeenCalledTimes(2);
  });
  await waitFor(() => {
    expect(screen.queryByText("more WORK")).toBeNull();
  });
  expect(screen.getByText("More work")).toBeVisible();
  const originals = save.mock.calls[0]?.[1].items;
  const written = save.mock.calls[1]?.[0] as { items: { stableId: string }[] };
  for (const row of originals ?? [])
    expect(written.items.some((item) => item.stableId === row.stableId)).toBe(true);
  expect(written.items).toHaveLength((originals ?? []).length + 1);
  expect(screen.queryByTestId("overview-undo-btn")).toBeNull();
  expect(screen.getAllByText("Current work")).toHaveLength(1);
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
  await screen.findByText("No report objects are assigned to you yet");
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
  const stale = notice.getByRole("button", { name: "Remove duplicates" });
  await user.click(screen.getByRole("button", { name: /^more WORK: Edit text, This week$/u }));
  const inline = screen.getByRole("textbox", { name: "Edit item text" });
  await user.type(inline, " changed{Enter}");
  await waitFor(() => {
    expect(save).toHaveBeenCalledTimes(2);
  });
  await waitFor(() => {
    expect(stale).not.toBeInTheDocument();
  });
  expect(screen.queryByRole("button", { name: "Remove duplicates" })).toBeNull();
  expect(notice.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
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

it("keeps the composition visible until the keyboard commits it", async () => {
  showWeek();
  const field = await screen.findByRole("textbox", { name: fieldName });
  fireEvent.compositionStart(field);
  fireEvent.input(field, { target: { value: "ni" }, isComposing: true });
  expect(field).toHaveValue("ni");
  fireEvent.compositionEnd(field, { target: { value: "你" } });
  expect(screen.getByDisplayValue("你")).toBeVisible();
});

it("restores the saved rows and no list draft after leaving during a write", async () => {
  const pending = Promise.withResolvers<undefined>();
  const echo = echoSaveDraft();
  const save = echoSaveDraft().mockImplementationOnce(async (input, current) => {
    await pending.promise;
    return echo(input, current);
  });
  function Route() {
    const [open, setOpen] = useState(true);
    return (
      <>
        <button
          type="button"
          onClick={() => {
            setOpen(!open);
          }}
        >
          Switch route
        </button>
        {open && <LeadForm reportId={REPORT_ID} mode="overview" />}
      </>
    );
  }
  render(
    <Wrapper inputProvider saveDraft={save}>
      <Route />
    </Wrapper>,
  );
  const toggle = screen.getByText("Switch route");
  const field = await screen.findByRole("textbox", { name: fieldName });
  paste(field, "Alpha\nBeta");
  await waitFor(() => {
    expect(save).toHaveBeenCalledOnce();
  });
  fireEvent.change(field, { target: { value: "Alpha\nBetaZ" } });
  expect(field).toHaveValue("Alpha\nBeta");
  fireEvent.click(toggle);
  await act(async () => {
    pending.resolve(undefined);
    await pending.promise;
  });
  fireEvent.click(toggle);
  await waitFor(() => {
    expect(screen.getByRole("textbox", { name: fieldName })).toHaveValue("");
  });
  expect(screen.getByRole("textbox", { name: fieldName })).not.toHaveFocus();
  expectBatch(save);
  expect(unloadBlocked()).toBe(false);
});

it("replaces a selected failed list with a new batch", async () => {
  const save = echoSaveDraft();
  showWeek(save);
  const field = await screen.findByRole("textbox", { name: fieldName });
  paste(field, invalid);
  if (!(field instanceof HTMLTextAreaElement)) throw new TypeError("Missing entry field");
  field.select();
  paste(field, "First\nSecond");
  expect(await screen.findByText("First")).toBeVisible();
  expect(screen.getByText("Second")).toBeVisible();
  expect(save).toHaveBeenCalledOnce();
  expect(field).toHaveValue("");
});

it("retries a corrected retained list as rows on Enter", async () => {
  const save = echoSaveDraft();
  showWeek(save);
  const field = await screen.findByRole("textbox", { name: fieldName });
  paste(field, invalid);
  fireEvent.change(field, { target: { value: "Alpha\nBeta" } });
  fireEvent.keyDown(field, { key: "Enter" });
  expect(await screen.findByText("Alpha")).toBeVisible();
  expect(screen.getByText("Beta")).toBeVisible();
  expect(save).toHaveBeenCalledOnce();
});

it("ignores clipboard lines containing only whitespace", async () => {
  const save = echoSaveDraft();
  showWeek(save);
  const field = await screen.findByRole("textbox", { name: fieldName });
  paste(field, " \n  \n");
  expect(field).toHaveValue("");
  expect(unloadBlocked()).toBe(false);
  expect(save).not.toHaveBeenCalled();
});

it.each(["Undo", "Remove duplicates"])(
  "keeps both batch actions when the active editor refuses %s",
  async (action) => {
    const save = echoSaveDraft();
    const user = showWeek(save);
    paste(await screen.findByRole("textbox", { name: fieldName }), `${block}\nmore WORK`);
    await summary();
    await user.type(screen.getByRole("textbox", { name: nextName }), "Z");
    expect(screen.getByDisplayValue("Z")).toBeVisible();
    const notice = await summary();
    // Activate without blurring the entry: blur itself writes the pending next plan.
    fireEvent.click(notice.getByRole("button", { name: action }));
    expect(notice.getByRole("button", { name: "Undo" })).toBeVisible();
    expect(notice.getByRole("button", { name: "Remove duplicates" })).toBeVisible();
    expect(screen.getByDisplayValue("Z")).toHaveFocus();
    expect(screen.getByText("more WORK")).toBeVisible();
    expect(save).toHaveBeenCalledOnce();
  },
);

const list = "Alpha\nBeta";
type Save = ReturnType<typeof echoSaveDraft>;

function expectBatch(save: Save) {
  const ids = save.mock.calls.map(([input]) => {
    const { items } = input as { items: { text: string; stableId: string }[] };
    const rows = items.filter((row) => ["Alpha", "Beta"].includes(row.text));
    expect(rows.map((row) => row.text)).toEqual(["Alpha", "Beta"]);
    return rows.map((row) => row.stableId);
  });
  expect(new Set(ids[0]).size).toBe(2);
  for (const pair of ids) expect(pair).toEqual(ids[0]);
  expect(screen.getAllByText("Alpha")).toHaveLength(1);
  expect(screen.getAllByText("Beta")).toHaveLength(1);
}

it.each(["Enter", "paste", "composition", "CRLF"])(
  "holds a slow batch through %s",
  async (action) => {
    const wait = Promise.withResolvers<undefined>();
    const echo = echoSaveDraft();
    const save = echoSaveDraft().mockImplementationOnce(async (input, current) => {
      await wait.promise;
      return echo(input, current);
    });
    showWeek(save);
    const field = await screen.findByRole("textbox", { name: fieldName });
    paste(field, action === "CRLF" ? "Alpha\r\nBeta" : list);
    if (action === "paste") paste(field, "Gamma\nDelta");
    await waitFor(() => {
      expect(save).toHaveBeenCalledOnce();
    });
    if (action === "Enter") fireEvent.keyDown(field, { key: "Enter" });
    if (action === "composition") {
      fireEvent.input(field, { target: { value: "X" }, isComposing: true });
      fireEvent.compositionEnd(field, { data: "Y" });
    }
    expect(field).toHaveAttribute("readonly");
    expect(field).toHaveAttribute("aria-busy", "true");
    expect(field).toHaveValue(list);
    await act(async () => {
      wait.resolve(undefined);
      await wait.promise;
    });
    await waitFor(() => {
      expect(field).toHaveValue("");
    });
    expect(field).not.toHaveAttribute("readonly");
    expect(field).toHaveFocus();
    expect(save).toHaveBeenCalledOnce();
    expectBatch(save);
    expect(unloadBlocked()).toBe(false);
  },
);

it.each(["Enter", "paste"])(
  "reuses the refused batch for %s, Retry save and Enter",
  async (action) => {
    const save = echoSaveDraft()
      .mockRejectedValueOnce(new Error("offline"))
      .mockRejectedValueOnce(new Error("offline"));
    const user = showWeek(save);
    const field = await screen.findByRole("textbox", { name: fieldName });
    paste(field, list);
    await screen.findByRole("button", { name: "Retry save" });
    expect(field).not.toHaveAttribute("readonly");
    expect(field).toHaveValue(list);
    if (action === "Enter") fireEvent.keyDown(field, { key: "Enter" });
    else paste(field, list);
    await waitFor(() => {
      expect(save).toHaveBeenCalledTimes(2);
    });
    expect(field).toHaveValue(list);
    await user.click(await screen.findByRole("button", { name: "Retry save" }));
    await waitFor(() => {
      expect(field).toHaveValue("");
    });
    fireEvent.keyDown(field, { key: "Enter" });
    expect(save).toHaveBeenCalledTimes(3);
    expectBatch(save);
    expect(unloadBlocked()).toBe(false);
  },
);

it("keeps a changed list separate until the outstanding request is resolved", async () => {
  const save = echoSaveDraft().mockRejectedValueOnce(new Error("offline"));
  const user = showWeek(save);
  const field = await screen.findByRole("textbox", { name: fieldName });
  paste(field, list);
  const retry = await screen.findByRole("button", { name: "Retry save" });
  fireEvent.change(field, { target: { value: "Gamma\nDelta" } });
  fireEvent.keyDown(field, { key: "Enter" });
  expect(save).toHaveBeenCalledOnce();
  expect(field).toHaveValue("Gamma\nDelta");
  await user.click(retry);
  await waitFor(() => {
    expect(save).toHaveBeenCalledTimes(2);
  });
  await waitFor(() => {
    expect(screen.queryByRole("button", { name: "Retry save" })).toBeNull();
  });
  expect(field).toHaveValue("Gamma\nDelta");
  fireEvent.keyDown(field, { key: "Enter" });
  await waitFor(() => {
    expect(field).toHaveValue("");
  });
  expectBatch(save);
  expect(screen.getAllByText("Gamma")).toHaveLength(1);
  expect(screen.getAllByText("Delta")).toHaveLength(1);
  expect(save).toHaveBeenCalledTimes(3);
});
