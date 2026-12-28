import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  type AuthorReportSectionReadModel,
  authorReportSectionReadModelSchema,
  type ReportSectionReadModel,
} from "@weeklyreport/shared";
import { toast } from "sonner";
import { describe, expect, it, vi } from "vitest";

import type { LeadFormDraftSaveInput } from "../../../../../report-sections/model/lead-form/lead-form-write-port/lead-form-write-port";
import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import {
  ACTIVITY_ID,
  pollUntil,
  PROJECT_ID,
  REPORT_ID,
  Wrapper,
} from "../tests/lead-status-overview.fixtures";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

type SaveDraft = (
  input: unknown,
  current: ReportSectionReadModel,
) => Promise<AuthorReportSectionReadModel>;

const KIND_LABELS = {
  risk: { field: "Risk", add: "+ Risk", ownerKey: "projectId" },
  decision: { field: "Decision", add: "+ Decision", ownerKey: "productId" },
} as const;

function expectedRecord(kind: "risk" | "decision", parent: string) {
  const product = parent === "Payments";
  return {
    ...KIND_LABELS[kind],
    activityId: parent === "Operational duty" ? ACTIVITY_ID : null,
    stageNames: product ? ["Development"] : [],
    ownerId: product ? PROJECT_ID : null,
  };
}

function rowsOf(request: LeadFormDraftSaveInput, kind: "risk" | "decision") {
  return kind === "risk" ? request.risks : request.decisions;
}

describe.each(["risk", "decision"] as const)("Overview modal %s", (kind) => {
  it("persists explicit cancellation and retries its lost response with the same deletion intent", async () => {
    const original = Promise.withResolvers<AuthorReportSectionReadModel>();
    const cancelled = Promise.withResolvers<AuthorReportSectionReadModel>();
    let attempts = 0;
    const saveDraft = vi.fn<SaveDraft>(() => {
      attempts += 1;
      if (attempts === 1) return original.promise;
      if (attempts === 2) return Promise.reject(new Error("Cancellation response lost"));
      return cancelled.promise;
    });
    const user = userEvent.setup();
    render(
      <Wrapper withActivity inputProvider saveDraft={saveDraft}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );
    await openUnitRecord(user, "Operational duty", kind);
    const form = await screen.findByRole("form", {
      name: `Add ${kind} to Operational duty`,
    });
    const primary = within(form).getByRole("textbox", {
      name: kind === "risk" ? "Risk" : "Decision",
    });
    await user.type(primary, "Cancelled contextual draft");
    fireEvent.submit(form);
    await waitFor(() => {
      expect(saveDraft).toHaveBeenCalledTimes(1);
    });
    await user.click(within(form).getByRole("button", { name: "Cancel" }));
    expect(form).toBeInTheDocument();
    expect(saveDraft).toHaveBeenCalledTimes(1);
    const first = saveDraft.mock.calls[0];
    if (!first) throw new Error("Expected original request");
    const firstRequest = first[0] as LeadFormDraftSaveInput;
    await act(async () => {
      original.resolve(echoRecordRequest(firstRequest, first[1]));
      await original.promise;
    });
    await waitFor(() => {
      expect(saveDraft).toHaveBeenCalledTimes(2);
    });
    const second = saveDraft.mock.calls[1];
    if (!second) throw new Error("Expected cancellation request");
    const secondRequest = second[0] as LeadFormDraftSaveInput;
    const identity = (kind === "risk" ? firstRequest.risks : firstRequest.decisions)[0]?.stableId;
    expect(secondRequest).toHaveProperty("deletedIncompleteRecords", [
      { kind, stableId: identity },
    ]);
    expect(secondRequest.version).toBe(firstRequest.version + 1);
    expect(primary).toHaveValue("Cancelled contextual draft");
    await waitFor(() => {
      expect(within(form).getByRole("button", { name: "Save" })).toBeEnabled();
    });
    fireEvent.submit(form);
    await waitFor(() => {
      expect(saveDraft).toHaveBeenCalledTimes(3);
    });
    expect(saveDraft.mock.calls[2]?.[0]).toEqual(secondRequest);
    await act(async () => {
      cancelled.resolve(echoRecordRequest(secondRequest, second[1]));
      await cancelled.promise;
    });
    await waitFor(() => {
      expect(form).not.toBeInTheDocument();
    });
    expect(toast.success).not.toHaveBeenCalled();
  });

  it.each(["Payments", "Operational duty"])(
    "saves minimal input for %s and confirms only after the server replies",
    async (parent) => {
      const response = Promise.withResolvers<AuthorReportSectionReadModel>();
      const saveDraft = vi.fn<SaveDraft>(() => response.promise);
      const expected = expectedRecord(kind, parent);
      const user = userEvent.setup();
      render(
        <Wrapper withActivity inputProvider saveDraft={saveDraft}>
          <LeadForm reportId={REPORT_ID} mode="overview" />
        </Wrapper>,
      );
      await openUnitRecord(user, parent, kind);
      const form = await screen.findByRole("form", {
        name: `Add ${kind} to ${parent}`,
      });
      expect(form.closest("[data-overview-create-lane]")).toBeNull();
      expect(form.closest("article")).toBeNull();
      const primary = within(form).getByRole("textbox", { name: expected.field });
      expect(primary).toHaveFocus();
      expect(screen.getByRole("dialog")).toContainElement(form);
      expect(saveDraft).not.toHaveBeenCalled();
      await user.type(primary, "Minimum contextual draft");
      const savedBefore = vi.mocked(toast.success).mock.calls.length;
      fireEvent.submit(form);
      await pollUntil(() => {
        expect(saveDraft).toHaveBeenCalledTimes(1);
      });
      expect(primary).toBeDisabled();
      expect(within(form).getByRole("button", { name: "Cancel" })).toBeEnabled();
      expect(vi.mocked(toast.success).mock.calls).toHaveLength(savedBefore);
      const call = saveDraft.mock.calls[0];
      expect(call).toBeDefined();
      if (!call) throw new Error("Expected dispatched draft");
      const request = call[0] as LeadFormDraftSaveInput;
      const rows = rowsOf(request, kind);
      expect(rows).toHaveLength(1);
      expect(rows[0]?.stableId).toEqual(expect.any(String));
      expect(rows[0]).toMatchObject({
        impact: null,
        activityId: expected.activityId,
        stageNames: expected.stageNames,
      });
      expect(rows[0]).toHaveProperty(expected.ownerKey, expected.ownerId);
      await act(async () => {
        response.resolve(echoRecordRequest(request, call[1]));
        await response.promise;
      });
      await pollUntil(() => {
        expect(form).not.toBeInTheDocument();
      });
      expect(toast.success).toHaveBeenLastCalledWith("Saved draft — needs details");
      expect(
        within(screen.getByRole("article", { name: new RegExp(parent) })).getByRole("button", {
          name: expected.add,
        }),
      ).toHaveFocus();
    },
  );
});

function echoRecordRequest(request: LeadFormDraftSaveInput, section: ReportSectionReadModel) {
  return authorReportSectionReadModelSchema.parse({
    ...section,
    version: request.version + 1,
    items: request.items,
    risks: request.risks,
    decisions: request.decisions,
  });
}

// The overview renders while its editor is still loading and mounts again once the editor is
// ready, so a unit is taken only after the ready editor has brought its document actions.
async function findEditableUnit(parent: string): Promise<HTMLElement> {
  await screen.findByRole("group", { name: "Document actions" });
  return screen.getByRole("article", { name: new RegExp(parent) });
}

async function openUnitRecord(
  user: ReturnType<typeof userEvent.setup>,
  parent: string,
  kind: string,
) {
  const unit = await findEditableUnit(parent);
  await user.click(
    within(unit).getByRole("button", { name: kind === "decision" ? "+ Decision" : "+ Risk" }),
  );
}

it("opens creation and editing in a dialog and displays saved rows inline", async () => {
  const user = userEvent.setup();
  const saved: LeadFormDraftSaveInput[] = [];
  render(
    <Wrapper
      inputProvider
      saveDraft={(input, current) => {
        const req = input as LeadFormDraftSaveInput;
        saved.push(req);
        return Promise.resolve(echoRecordRequest(req, current));
      }}
    >
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const unit = await findEditableUnit("Payments");
  await user.click(within(unit).getByRole("button", { name: "+ Risk" }));
  const form = await within(await screen.findByRole("dialog")).findByRole("form", {
    name: "Add risk to Payments",
  });
  await user.type(within(form).getByRole("textbox", { name: "Risk" }), "Gateway timeout spike");
  await user.type(within(form).getByRole("textbox", { name: "Impact" }), "Checkout retries");
  await user.type(
    within(form).getByRole("textbox", { name: "Mitigation" }),
    "Raise circuit threshold",
  );
  await user.click(within(form).getByRole("button", { name: "Save" }));
  await pollUntil(() => {
    expect(saved).toHaveLength(1);
  });

  const list = await within(unit).findByRole("list", { name: "Risks and decisions for Payments" });
  expect(within(list).getByText("Gateway timeout spike")).toBeVisible();
  expect(
    within(list).getByText("Impact: Checkout retries · Mitigation: Raise circuit threshold"),
  ).toBeVisible();

  await user.click(within(list).getByRole("button", { name: "Edit risk: Gateway timeout spike" }));
  const editForm = await within(await screen.findByRole("dialog")).findByRole("form", {
    name: "Add risk to Payments",
  });
  const riskField = within(editForm).getByRole("textbox", { name: "Risk" });
  await user.clear(riskField);
  await user.type(riskField, "Gateway timeout resolved");
  await user.click(within(editForm).getByRole("button", { name: "Save" }));
  await pollUntil(() => {
    expect(saved).toHaveLength(2);
  });
  expect(await within(list).findByText("Gateway timeout resolved")).toBeVisible();
});

it("keeps risk details across a switch and confirms dismissal once", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper inputProvider>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await openUnitRecord(user, "Payments", "risk");
  const dialog = await screen.findByRole("dialog");
  expect(within(dialog).getByRole("textbox", { name: "Risk" })).toHaveFocus();
  await user.type(within(dialog).getByRole("textbox", { name: "Mitigation" }), "Rollback");
  await user.click(within(dialog).getByRole("button", { name: "Switch to decision" }));
  await user.click(within(dialog).getByRole("button", { name: "Switch to risk" }));
  expect(within(dialog).getByRole("textbox", { name: "Mitigation" })).toHaveValue("Rollback");
  await user.keyboard("{Escape}");
  expect(await screen.findAllByRole("alertdialog")).toHaveLength(1);
});
