import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TRPCClientError } from "@trpc/client";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { expect, it, vi } from "vitest";

import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import {
  echoSaveDraft,
  openItemEditor,
  pollUntil,
  REPORT_ID,
  SECOND_PROJECT_ID,
  Wrapper,
} from "../tests/lead-status-overview.fixtures";

vi.mock("sonner", () => ({
  toast: Object.assign(vi.fn(), {
    error: vi.fn(),
    success: vi.fn(),
    info: vi.fn(),
  }),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
function staleRevisionSave() {
  return vi.fn((_input: unknown, current: ReportSectionReadModel) => {
    const conflict = new TRPCClientError("stale version");
    Object.defineProperty(conflict, "data", { value: { httpStatus: 409, code: "CONFLICT" } });
    Object.defineProperty(conflict, "serverSection", {
      value: {
        ...current,
        version: current.version + 1,
        items: current.items.map((item) =>
          item.text === "Current work" ? { ...item, text: "Other tab revision" } : item,
        ),
      },
    });
    return Promise.reject(conflict);
  });
}

it("keeps local text on a version conflict and opens the other tab's saved revision", async () => {
  const user = userEvent.setup();
  const saveDraft = staleRevisionSave();
  render(
    <Wrapper saveDraft={saveDraft}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await openItemEditor(user, "Current work");
  const field = screen.getByRole("textbox", { name: /Description/ });
  await user.type(field, " local edit");
  await user.click(screen.getByRole("button", { name: "Save" }));
  const recovery = await screen.findByRole("dialog", { name: "Unsaved update recovery" });
  expect(within(recovery).getByRole("textbox", { name: /Description/ })).toHaveValue(
    "Current work local edit",
  );
  await user.click(within(recovery).getByRole("button", { name: "Copy text" }));
  expect(await navigator.clipboard.readText()).toContain("Current work local edit");
  await user.click(await within(recovery).findByRole("button", { name: "Open latest version" }));
  expect(await screen.findByRole("textbox", { name: /^Description/ })).toHaveValue(
    "Other tab revision",
  );
  expect(saveDraft).toHaveBeenCalledOnce();
});

it("accepts successive local edits to text, progress, parent stage and next step", async () => {
  const user = userEvent.setup();
  const saveDraft = echoSaveDraft();
  render(
    <Wrapper saveDraft={saveDraft} currentWorkflowStatus="planned">
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await openItemEditor(user, "Current work");
  const form = screen.getByRole("form", { name: "This week update for Payments" });
  await user.type(within(form).getByRole("textbox", { name: /Description/ }), " revised");
  await user.click(within(form).getByRole("button", { name: "In progress" }));
  await user.selectOptions(
    within(form).getByLabelText("Report object"),
    `product:${SECOND_PROJECT_ID}`,
  );
  await user.click(within(form).getByRole("button", { name: "Save" }));
  await pollUntil(() => {
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  await user.click(
    await screen.findByRole("button", { name: "Edit details: Current work revised" }),
  );
  const record = screen.getByRole("dialog", { name: "Item" });
  await user.type(within(record).getByRole("textbox", { name: /^Next step/ }), "Verify");
  await user.click(within(record).getByRole("button", { name: "Save" }));
  await pollUntil(() => {
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  expect(saveDraft).toHaveBeenCalledTimes(2);
  const latest = saveDraft.mock.calls[1]?.[0] as { items: ReportSectionReadModel["items"] };
  expect(latest.items.find((item) => item.text === "Current work revised")).toMatchObject({
    workflowStatus: "in_progress",
    stageNames: ["Analysis"],
    nextStepText: "Verify",
  });
});
