import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import { echoSaveDraft, REPORT_ID, Wrapper } from "../tests/lead-status-overview.fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

async function pasteList(saveDraft: ReturnType<typeof echoSaveDraft>) {
  render(
    <Wrapper inputProvider saveDraft={saveDraft}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const field = await screen.findByRole("textbox", {
    name: "Add what happened — Payments, This week",
  });
  field.focus();
  fireEvent.paste(field, { clipboardData: { getData: () => "Alpha\nBeta" } });
  await waitFor(() => {
    expect(saveDraft).toHaveBeenCalledOnce();
  });
  return field;
}

async function startPlan(fail = false) {
  const wait = Promise.withResolvers<undefined>();
  const echo = echoSaveDraft();
  const save = echoSaveDraft().mockImplementationOnce(async (input, current) => {
    await wait.promise;
    if (fail) throw new Error("offline");
    return echo(input, current);
  });
  save.mockImplementationOnce(async (input, current) => {
    const saved = await echo(input, current);
    return {
      ...saved,
      items: saved.items.map((item) =>
        item.stableId === undefined
          ? { ...item, id: crypto.randomUUID(), stableId: crypto.randomUUID() }
          : item,
      ),
    };
  });
  const field = await pasteList(save);
  const plan = screen.getByRole("textbox", { name: "Plan something — Payments, Next week" });
  plan.focus();
  const finish = async (away = false) => {
    await act(async () => {
      wait.resolve(undefined);
      await wait.promise;
    });
    if (away)
      await waitFor(() => {
        expect(echo).toHaveBeenCalledOnce();
      });
    if (fail || away) return;
    await waitFor(() => {
      expect(field).toHaveValue("");
    });
  };
  return { plan, finish, save };
}

it("keeps composition and focus in the next column when the paste settles", async () => {
  const { plan, finish } = await startPlan();
  fireEvent.compositionStart(plan);
  fireEvent.input(plan, { target: { value: "Plan" }, isComposing: true });
  await finish();
  expect(plan).toHaveFocus();
  expect(plan).toHaveValue("Plan");
});

it.each(["before", "after"])("saves once with Enter %s the paste reply", async (when) => {
  const user = userEvent.setup();
  const { plan, finish, save } = await startPlan();
  await user.type(plan, "Plan delivery");
  expect(screen.queryByRole("form", { name: "Add item for Payments, next week" })).toBeNull();
  if (when === "before") await user.keyboard("{Enter}");
  expect(plan).toHaveFocus();
  expect(plan).toHaveValue("Plan delivery");
  expect(save).toHaveBeenCalledOnce();
  await finish();
  if (when === "after") {
    const form = await screen.findByRole("form", { name: "Add item for Payments, next week" });
    const title = within(form).getByRole("textbox");
    expect(title).toHaveValue("Plan delivery");
    expect(title).toHaveFocus();
    await user.keyboard("{Enter}");
  }
  await waitFor(() => {
    expect(save).toHaveBeenCalledTimes(2);
  });
  await waitFor(() => {
    expect(
      screen.getByRole("textbox", { name: "Plan something — Payments, Next week" }),
    ).toHaveValue("");
  });
  const submitted = save.mock.calls[1]?.[0] as { items: { text: string; type: string }[] };
  expect(submitted.items.filter((item) => item.text === "Plan delivery")).toMatchObject([
    { type: "next" },
  ]);
  expect(screen.getByText("Plan delivery")).toBeVisible();
});

it("does not append unchanged lines after retrying an edited list", async () => {
  const save = echoSaveDraft().mockRejectedValueOnce(new Error("offline"));
  const field = await pasteList(save);
  const retry = await screen.findByRole("button", { name: "Retry save" });
  fireEvent.change(field, { target: { value: "Alpha\nGamma" } });
  fireEvent.click(retry);
  await waitFor(() => {
    expect(retry).not.toBeInTheDocument();
  });
  fireEvent.keyDown(field, { key: "Enter" });
  await waitFor(() => {
    expect(field).toHaveValue("");
  });
  expect(screen.getAllByText("Alpha")).toHaveLength(1);
  expect(screen.getAllByText("Gamma")).toHaveLength(1);
});

it("can retry a refused paste with a plan waiting in the other column", async () => {
  const user = userEvent.setup();
  const { plan, finish, save } = await startPlan(true);
  await user.type(plan, "Plan delivery");
  await finish();
  const retry = await screen.findByRole("button", { name: "Retry save" });
  expect(retry).not.toHaveAttribute("aria-disabled", "true");
  await user.click(retry);
  await waitFor(() => {
    expect(save).toHaveBeenCalledTimes(2);
  });
  expect(await screen.findByDisplayValue("Plan delivery")).toHaveFocus();
  expect(screen.getAllByText("Alpha")).toHaveLength(1);
});

it("keeps the original row identities across two refused corrections", async () => {
  const echo = echoSaveDraft();
  const save = echoSaveDraft()
    .mockRejectedValueOnce(new Error("offline"))
    .mockImplementationOnce(echo)
    .mockRejectedValueOnce(new Error("offline"));
  const field = await pasteList(save);
  for (const text of ["Alpha\nGamma", "Alpha\nDelta"]) {
    const retry = await screen.findByRole("button", { name: "Retry save" });
    fireEvent.change(field, { target: { value: text } });
    fireEvent.click(retry);
    await waitFor(() => {
      expect(retry).not.toBeInTheDocument();
    });
    fireEvent.keyDown(field, { key: "Enter" });
  }
  await waitFor(() => {
    expect(field).toHaveValue("");
  });
  expect(save).toHaveBeenCalledTimes(5);
  expect(screen.getAllByText("Alpha")).toHaveLength(1);
  expect(screen.getAllByText("Delta")).toHaveLength(1);
});

it("leaves another edit intact and opens the waiting plan only on return", async () => {
  const user = userEvent.setup();
  const { plan, finish, save } = await startPlan();
  await user.type(plan, "Plan delivery");
  await user.click(screen.getByRole("button", { name: "Current work: Edit text, This week" }));
  const editor = screen.getByRole("textbox", { name: "Edit item text" });
  await user.clear(editor);
  await user.type(editor, "Not finished");
  await finish();
  expect(editor).toHaveFocus();
  expect(editor).toHaveValue("Not finished");
  expect(save).toHaveBeenCalledOnce();
  expect(screen.queryByRole("form", { name: "Add item for Payments, next week" })).toBeNull();
  expect(plan).toHaveValue("Plan delivery");
  await user.keyboard("{Escape}");
  await user.click(plan);
  const form = await screen.findByRole("form", { name: "Add item for Payments, next week" });
  expect(within(form).getByRole("textbox")).toHaveValue("Plan delivery");
});

it("stays in review when the paste reply arrives", async () => {
  const user = userEvent.setup();
  const { plan, finish, save } = await startPlan();
  await user.type(plan, "Plan delivery");
  await user.click(screen.getByRole("button", { name: "Review" }));
  const review = await screen.findByTestId("guided-preview-step");
  await finish(true);
  expect(review).toBeVisible();
  expect(save).toHaveBeenCalledOnce();
  expect(screen.queryByRole("form", { name: "Add item for Payments, next week" })).toBeNull();
});

it("keeps Enter with its own waiting field", async () => {
  const user = userEvent.setup();
  const { plan, finish, save } = await startPlan();
  await user.type(plan, "Plan delivery{Enter}");
  const other = screen.getByRole("textbox", { name: "Plan something — Analytics, Next week" });
  await user.type(other, "Another plan");
  await user.click(plan);
  await finish();
  await waitFor(() => {
    expect(save).toHaveBeenCalledTimes(2);
  });
  expect(await screen.findByText("Plan delivery", { selector: "span" })).toBeVisible();
  expect(screen.getByDisplayValue("Another plan")).toBeVisible();
});
