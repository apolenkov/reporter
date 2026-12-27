import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import {
  echoSaveDraft,
  itemPreview,
  REPORT_ID,
  Wrapper,
} from "../tests/lead-status-overview.fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

it("saves a record through its anchored form using the section draft", async () => {
  const saveDraft = echoSaveDraft();
  const user = userEvent.setup();
  render(
    <Wrapper saveDraft={saveDraft}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const preview = await itemPreview("Current work");
  await user.click(
    within(preview).getByRole("button", {
      name: "Edit details: Current work",
    }),
  );
  const panel = await screen.findByRole("dialog", { name: "Item" });
  const text = within(panel).getByRole("textbox", { name: /^Description/ });
  await user.clear(text);
  await user.type(text, "Revised delivery");
  await user.type(within(panel).getByRole("textbox", { name: /^Next step/ }), "Check result");
  expect(saveDraft).not.toHaveBeenCalled();
  await user.click(within(panel).getByRole("button", { name: "Save" }));
  await waitFor(() => {
    expect(saveDraft).toHaveBeenCalledTimes(1);
  });
  const input = saveDraft.mock.calls[0]?.[0] as {
    items: { text: string; nextStepText: string | null; type: string }[];
  };
  expect(input.items.find((row) => row.text === "Revised delivery")).toMatchObject({
    nextStepText: "Check result",
    type: "current",
  });
});
