import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
it("keeps the text and one blocker when its write fails", async () => {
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
  const field = within(panel).getByRole("textbox", { name: /^Description/ });
  await user.type(field, " dispatched{Control>}{Enter}{/Control}");
  await waitFor(() => {
    expect(save).toHaveBeenCalledOnce();
  });
  await act(async () => {
    request.reject(new Error("Unavailable"));
    await request.promise.catch(() => undefined);
  });
  expect(
    await within(panel).findByText("Save failed. Your update is still here; try saving again."),
  ).toBeVisible();
  expect(field).toHaveValue("Current work dispatched");
  expect(within(panel).getByRole("button", { name: "Save" })).toBeEnabled();
  expect(within(panel).getByRole("button", { name: "Cancel" })).toBeEnabled();
  // The window covers the page; a click that still reaches Submit must not leave it.
  fireEvent.click(screen.getByTestId("lead-completion-submit"));
  expect(screen.queryByTestId("guided-preview-step")).toBeNull();
  expect(field).toBeVisible();
  expect(field).toHaveValue("Current work dispatched");
  expect(toast.info).toHaveBeenCalledWith(
    expect.stringMatching(/Unsaved update: Current work dispatched/),
  );
});
