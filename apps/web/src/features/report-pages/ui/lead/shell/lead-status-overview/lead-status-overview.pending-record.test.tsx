import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { expect, it, vi } from "vitest";

import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import { itemPreview, REPORT_ID, Wrapper } from "../tests/lead-status-overview.fixtures";
vi.mock("sonner", () => ({ toast: { info: vi.fn(), error: vi.fn(), success: vi.fn() } }));
vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
it("retains newer popover text and one blocker when an earlier write fails", async () => {
  const user = userEvent.setup();
  const request = Promise.withResolvers<never>();
  const save = vi.fn(() => request.promise);
  render(
    <Wrapper saveDraft={save}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await user.click(
    within(await itemPreview("Current work")).getByRole("button", {
      name: /Edit details:/,
    }),
  );
  const panel = screen.getByRole("dialog", { name: "Item" });
  const field = within(panel).getByRole("textbox", { name: "Item text" });
  await user.type(field, " dispatched{Enter}");
  await waitFor(() => {
    expect(save).toHaveBeenCalledOnce();
  });
  await user.type(field, " later");
  await act(async () => {
    request.reject(new Error("Unavailable"));
    await request.promise.catch(() => undefined);
  });
  expect(
    await within(panel).findByText("Not saved. The connection dropped. Your text is kept here."),
  ).toBeVisible();
  expect(field).toHaveValue("Current work dispatched later");
  expect(within(panel).getByRole("button", { name: "Retry" })).toBeEnabled();
  expect(within(panel).getByRole("button", { name: "Discard" })).toBeEnabled();
  await user.click(screen.getByTestId("lead-completion-submit"));
  expect(screen.queryByTestId("guided-preview-step")).toBeNull();
  expect(field).toBeVisible();
  expect(field).toHaveValue("Current work dispatched later");
  expect(toast.info).toHaveBeenCalledWith(
    expect.stringMatching(/Unsaved update: Current work dispatched later/),
  );
});
