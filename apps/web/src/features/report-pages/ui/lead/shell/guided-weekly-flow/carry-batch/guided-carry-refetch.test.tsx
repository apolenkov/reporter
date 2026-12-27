import { QueryClient } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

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

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

async function loseReply(resolvePlan: ResolvePlan, answer: string) {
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
  await choose(user, answerField(CARRY_ITEM.text), answer);
  if (answer.endsWith("…")) {
    await user.type(
      await screen.findByRole("textbox", { name: /Finish gateway/u }),
      "No longer needed",
    );
    await user.click(screen.getByRole("button", { name: "Save" }));
  }
  expect(screen.getByRole("button", { name: /^Last week/ })).toHaveTextContent("1");
  await within(carryRow(step, CARRY_ITEM.text)).findByRole("alert");
  await act(async () => {
    await client.refetchQueries({ type: "active" });
  });
  return step;
}

it.each([
  ["Done", "Done"],
  ["Continue this week", "In This week"],
  ["Move to next week", "In Next week"],
  ["Won’t do…", "Won't do"],
])("recognizes %s on refetch when only the command reply was lost", async (answer, label) => {
  const server = planServer([CARRY_ITEM]);
  const resolvePlan = vi.fn<ResolvePlan>(async (input, section) => {
    const result = (await server(input, section)) as { section: unknown };
    throw Object.assign(new Error("network unavailable"), { serverSection: result.section });
  });
  const step = await loseReply(resolvePlan, answer);
  await waitFor(() => {
    expect(within(step).queryByRole("alert")?.textContent).toBeUndefined();
  });
  expect(screen.getByRole("button", { name: /^Last week/ })).not.toHaveTextContent("1");
  const summary = within(step).getByTestId("guided-carried-summary");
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
  const step = await loseReply(resolvePlan, "Won’t do…");
  expect(within(step).getByRole("alert")).toBeVisible();
  expect(screen.getByRole("textbox", { name: /Finish gateway/u })).toHaveValue("No longer needed");
  expect(within(step).queryByTestId("guided-carried-summary")).toBeNull();
  expect(resolvePlan).toHaveBeenCalledOnce();
});
