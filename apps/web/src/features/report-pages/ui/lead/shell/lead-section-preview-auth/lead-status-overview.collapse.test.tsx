import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import { itemPreview, REPORT_ID, Wrapper } from "../tests/lead-status-overview.fixtures";
vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
it("keeps a changed record draft when its Product is collapsed and expanded", async () => {
  const user = userEvent.setup();
  const save = vi.fn();
  render(
    <Wrapper saveDraft={save}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const row = await itemPreview("Current work");
  await user.click(within(row).getByRole("button", { name: /^Edit details:/ }));
  await user.type(screen.getByRole("textbox", { name: "Item text" }), " retained");
  await user.click(screen.getByRole("button", { name: "Collapse Payments" }));
  // Hidden on screen by a class, so that paper still prints the collapsed records.
  expect(row.closest("[inert]")).toHaveClass("hidden");
  expect(screen.queryByRole("dialog", { name: "Item" })).toBeNull();
  await user.click(screen.getByRole("button", { name: "Expand Payments" }));
  expect(screen.getByRole("textbox", { name: "Item text" })).toHaveValue("Current work retained");
  expect(save).not.toHaveBeenCalled();
});
