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

async function startPlan() {
  const wait = Promise.withResolvers<undefined>();
  const echo = echoSaveDraft();
  const save = echoSaveDraft().mockImplementationOnce(async (input, current) => {
    await wait.promise;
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
  const finish = async () => {
    await act(async () => {
      wait.resolve(undefined);
      await wait.promise;
    });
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

it("opens the next form during a normal write and saves with the first Enter", async () => {
  const user = userEvent.setup();
  const { plan, finish, save } = await startPlan();
  await user.type(plan, "Plan delivery");
  const form = screen.getByRole("form", { name: "Add item for Payments, next week" });
  const title = within(form).getByRole("textbox");
  expect(title).toHaveValue("Plan delivery");
  await finish();
  expect(title).toHaveFocus();
  await user.keyboard("{Enter}");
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
