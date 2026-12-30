import { QueryClient } from "@tanstack/react-query";
import { act, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { makeReportSectionFixture } from "../../../../../../../test-utils/report-section-fixtures";
import { emptyFlowState } from "../../guided-weekly-state/guided-flow-state";
import { LeadForm } from "../../lead-form-unfinished-save/lead-form";
import {
  answerField,
  CARRY_ITEM,
  carryRow,
  choose,
  planServer,
  type ResolvePlan,
} from "../../tests/guided-carry.fixtures";
import { REPORT_ID, Wrapper } from "../../tests/lead-status-overview.fixtures";
import { useCarryAnswers } from "./use-carry-answers";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

async function loseReply(resolvePlan: ResolvePlan, answer: string, second?: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const user = userEvent.setup();
  render(
    <Wrapper client={client} predecessorItem={CARRY_ITEM} resolvePlan={resolvePlan}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await user.click(await screen.findByRole("button", { name: /^Last week/ }));
  const step = await screen.findByTestId("guided-carry-step");
  await waitFor(() => {
    expect(answerField(CARRY_ITEM.text)).toBeEnabled();
  });
  const lastWeek = screen.getByRole("button", { name: /^Last week/ });
  await choose(user, answerField(CARRY_ITEM.text), answer);
  if (answer.endsWith("…")) {
    await user.type(
      await screen.findByRole("textbox", { name: /Finish gateway/u }),
      "No longer needed",
    );
    await user.click(screen.getByRole("button", { name: "Save" }));
  }
  expect(lastWeek).toHaveTextContent("1");
  const scope = answer.endsWith("…") ? screen.getByRole("dialog") : carryRow(step, CARRY_ITEM.text);
  await within(scope).findByRole("alert");
  if (second) {
    await choose(user, answerField(CARRY_ITEM.text), second);
    await within(carryRow(step, CARRY_ITEM.text)).findByRole("alert");
  }
  await act(async () => {
    await client.refetchQueries({ type: "active" });
  });
  return { step, user };
}

function loseCommandReply() {
  const server = planServer([CARRY_ITEM]);
  return vi.fn<ResolvePlan>(async (input, section) => {
    const result = (await server(input, section)) as { section: unknown };
    throw Object.assign(new Error("network unavailable"), { serverSection: result.section });
  });
}

it.each([
  ["Done", "Done"],
  ["Continue this week", "In This week"],
  ["Move to next week", "In Next week"],
  ["Won’t do…", "Won't do"],
])("recognizes %s on refetch when only the command reply was lost", async (answer, label) => {
  const resolvePlan = loseCommandReply();
  const { step } = await loseReply(resolvePlan, answer);
  const summary = await within(step).findByTestId("guided-carried-summary");
  await waitFor(() => {
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(within(step).queryByRole("alert")).toBeNull();
    expect(screen.getByRole("button", { name: /^Last week/ })).not.toHaveTextContent("1");
  });
  expect(within(summary).getByText(CARRY_ITEM.text).closest("li")).toHaveTextContent(label);
  expect(resolvePlan).toHaveBeenCalledOnce();
});

it("keeps a refusal and its reason if the reloaded version has no answer for this work", async () => {
  const resolvePlan = vi.fn<ResolvePlan>((_, section) =>
    Promise.reject(
      Object.assign(new Error("network unavailable"), {
        serverSection: { ...section, version: section.version + 1 },
      }),
    ),
  );
  const { step } = await loseReply(resolvePlan, "Won’t do…");
  expect(within(screen.getByRole("dialog")).getByRole("alert")).toBeVisible();
  expect(screen.getByRole("textbox", { name: /Finish gateway/u })).toHaveValue("No longer needed");
  expect(within(step).queryByTestId("guided-carried-summary")).toBeNull();
  expect(resolvePlan).toHaveBeenCalledOnce();
});

it("keeps the pause reason when the first command only created the current row", async () => {
  const resolvePlan = loseCommandReply();
  const { step, user } = await loseReply(resolvePlan, "Paused…");
  const reason = screen.getByRole("textbox", { name: /Finish gateway/u });
  expect(reason).toHaveValue("No longer needed");
  await user.click(screen.getByRole("button", { name: "Save" }));
  const summary = await within(step).findByTestId("guided-carried-summary");
  expect(within(summary).getByText(CARRY_ITEM.text).closest("li")).toHaveTextContent("In Pause");
  expect(resolvePlan).toHaveBeenCalledOnce();
});

it("keeps a visible warning when the first answer won over a different retry", async () => {
  const resolvePlan = loseCommandReply();
  resolvePlan
    .mockImplementationOnce(loseCommandReply())
    .mockRejectedValueOnce(new Error("conflict"));
  const { step } = await loseReply(resolvePlan, "Done", "Continue this week");
  const summary = await within(step).findByTestId("guided-carried-summary");
  expect(summary).toHaveTextContent("Done");
  expect(within(step).getByRole("alert")).toHaveTextContent("A different answer was saved");
  expect(resolvePlan).toHaveBeenCalledTimes(2);
});

it("skips a queued retry when a refresh has already closed its row", async () => {
  type Args = Parameters<typeof useCarryAnswers>[0];
  const row = {
    stableId: CARRY_ITEM.stableId,
    text: CARRY_ITEM.text,
  } as Args["candidates"][number];
  const held = Promise.withResolvers<null>();
  const onVerdict = vi.fn(() => held.promise);
  const editor = {
    draft: {
      section: makeReportSectionFixture({ reportId: REPORT_ID }),
      autosave: {},
      saveRecovery: null,
    },
    outcomes: { pending: false },
  } as unknown as Args["editor"];
  const { result, rerender } = renderHook(
    (candidates: Args["candidates"]) =>
      useCarryAnswers({
        editor,
        reportId: REPORT_ID,
        active: emptyFlowState(REPORT_ID),
        candidates,
        update: vi.fn(),
        onVerdict,
      }),
    { initialProps: [row] },
  );
  const first = result.current.answer(row, "done");
  const retry = result.current.answer(row, "done");
  await waitFor(() => {
    expect(onVerdict).toHaveBeenCalledOnce();
  });
  rerender([]);
  held.resolve(null);
  await Promise.all([first, retry]);
  expect(onVerdict).toHaveBeenCalledOnce();
});
