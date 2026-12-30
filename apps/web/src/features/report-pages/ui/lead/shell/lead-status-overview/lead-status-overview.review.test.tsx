import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { expect, it, vi } from "vitest";

import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import { choose } from "../tests/guided-carry.fixtures";
import { pollUntil, PROJECT_ID, REPORT_ID, Wrapper } from "../tests/lead-status-overview.fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const currentStableId = "a0000000-0000-4000-8000-000000000011";
const nextStableId = "a0000000-0000-4000-8000-000000000013";
const currentEntry = "Add what happened — Payments, This week";
const priorCommitment = {
  id: "a0000000-0000-4000-8000-000000000034",
  stableId: nextStableId,
  projectId: PROJECT_ID,
  activityId: null,
  type: "next",
  text: "Prior commitment",
  tag: "delivery",
  workflowStatus: "planned",
  carriedOver: false,
  stageNames: ["Development"],
} satisfies ReportSectionReadModel["items"][number];

type DraftRequest = Pick<ReportSectionReadModel, "items" | "version">;

function saveWithIdentity() {
  return vi.fn((input: unknown, current: ReportSectionReadModel) => {
    const draft = input as DraftRequest;
    return Promise.resolve({
      ...current,
      version: draft.version + 1,
      items: draft.items.map((item) =>
        current.items.some((row) => row.stableId === item.stableId)
          ? item
          : {
              ...item,
              id: "a0000000-0000-4000-8000-000000000021",
              stableId: item.stableId ?? "a0000000-0000-4000-8000-000000000022",
            },
      ),
    });
  });
}

const carryHint = "Carried over from last week. Confirm the status.";

it("keeps the carried hint compact while entering a new plan for next week", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper currentCarriedOver>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const next = await screen.findByRole("textbox", {
    name: "Plan something — Payments, Next week",
  });
  expect(screen.getByText(carryHint)).toHaveClass("sr-only");
  await user.type(next, "Verify delivery");
  const typed = await screen.findByDisplayValue("Verify delivery");
  expect(typed).toHaveFocus();
  expect(screen.getByText(carryHint)).toHaveClass("sr-only");
  await user.clear(typed);
  expect(screen.getByText(carryHint)).toHaveClass("sr-only");
});

it("blocks Submit after saving only a carried record's derived next step", async () => {
  const user = userEvent.setup();
  const saveDraft = saveWithIdentity();
  render(
    <Wrapper currentCarriedOver legacyNextText="Verify delivery" saveDraft={saveDraft}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await user.click(
    await screen.findByRole("button", {
      name: "Verify delivery: Edit text, Next week",
    }),
  );
  const input = screen.getByRole("textbox", { name: "Step text" });
  await user.clear(input);
  await user.type(input, "Verify the draft{Enter}");
  await pollUntil(() => {
    expect(saveDraft).toHaveBeenCalledOnce();
  });
  const draft = saveDraft.mock.calls[0]?.[0] as DraftRequest;
  expect(draft.items.find((item) => item.stableId === currentStableId)).toMatchObject({
    text: "Current work",
    nextStepText: "Verify the draft",
    carriedOver: true,
  });
  expect(screen.getByText(carryHint)).toHaveClass("sr-only");
  await pollUntil(() => {
    expect(screen.queryByRole("dialog", { name: "Item" })).toBeNull();
  });
  const submit = screen.getByRole("button", { name: "Next → Review" });
  await user.click(submit);
  const preview = await screen.findByTestId("guided-preview-step");
  expect(preview).toBeVisible();
  const hint = within(preview).getByText(carryHint);
  expect(hint).not.toHaveClass("sr-only");
  expect(hint).toBeVisible();
  expect(
    within(preview).getByRole("button", {
      name: "Review status of carried-over work “Current work” in the editor",
    }),
  ).toBeVisible();
  await user.click(screen.getByRole("button", { name: /Finish .* first/ }));
  expect(preview.querySelector("[data-blocking-issues] > li")).toHaveFocus();
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

it("offers a This week answer for the prior plan when its only record is in Next week", async () => {
  const user = userEvent.setup();
  const saveDraft = saveWithIdentity();
  render(
    <Wrapper saveDraft={saveDraft} predecessorItem={priorCommitment}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await choose(
    user,
    await screen.findByRole("button", { name: /^What about it\? Prior commitment/ }),
    "Done",
  );
  const prompt = await screen.findByRole("alertdialog", {
    name: "Already planned in Next week",
  });
  expect(saveDraft).not.toHaveBeenCalled();
  await user.click(within(prompt).getByRole("button", { name: "Bring into This week" }));
  await pollUntil(() => {
    expect(saveDraft).toHaveBeenCalledOnce();
  });
  const request = saveDraft.mock.calls[0]?.[0] as {
    items: ReportSectionReadModel["items"];
  };
  expect(request.items.filter((item) => item.stableId === nextStableId)).toEqual([
    expect.objectContaining({
      type: "current",
      workflowStatus: "done",
      text: "Next work",
    }),
  ]);
});

it("keeps the prior plan answered on reopening when Next has a persisted plan_next event", async () => {
  const state = {
    type: "next",
    workflowStatus: "planned",
    pausedReason: null,
    nextStepText: null,
    text: "Next work",
  } as const;
  const reopened = () => (
    <Wrapper
      predecessorItem={priorCommitment}
      nextOutcomeHistory={[
        {
          id: "a0000000-0000-4000-8000-000000000035",
          stableId: nextStableId,
          outcome: "plan_next",
          reason: null,
          actorId: "a0000000-0000-4000-8000-000000000036",
          actorName: "Test Lead",
          occurredAt: "2026-09-01T12:00:00.000Z",
          beforeState: state,
          afterState: state,
          reversesEventId: null,
        },
      ]}
    >
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>
  );
  const first = render(reopened());
  await screen.findByRole("button", {
    name: "Next work: Edit text, Next week",
  });
  first.unmount();

  render(reopened());
  const next = await screen.findByRole("button", {
    name: "Next work: Edit text, Next week",
  });
  expect(screen.queryByRole("button", { name: /^What about it. Prior commitment/ })).toBeNull();
  const currentLane = next
    .closest("article")
    ?.querySelector('[data-overview-lineage-lane="current"]');
  expect(currentLane).not.toHaveTextContent("Prior commitment");
  expect(currentLane).not.toHaveTextContent("Next work");
});

it("offers the existing Next placement again on reopening without a saved answer", async () => {
  const user = userEvent.setup();
  const saveDraft = saveWithIdentity();
  const resolvePlan = vi.fn();
  const page = () => (
    <Wrapper predecessorItem={priorCommitment} saveDraft={saveDraft} resolvePlan={resolvePlan}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>
  );
  const outcome = { name: /^What about it. Prior commitment/ };
  const first = render(page());
  const choices = await screen.findByRole("button", outcome);
  await choose(user, choices, "Move to next week");
  await pollUntil(() => {
    expect(screen.queryByRole("button", outcome)).toBeNull();
  });
  expect(saveDraft).not.toHaveBeenCalled();
  expect(resolvePlan).not.toHaveBeenCalled();
  first.unmount();

  render(page());
  expect(await screen.findByRole("button", outcome)).toBeVisible();
});

it("withholds Delete for published lineage outside the visible predecessor", async () => {
  const user = userEvent.setup();
  const saveDraft = saveWithIdentity();
  render(
    <Wrapper publishedItemStableIds={[currentStableId]} saveDraft={saveDraft}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await user.click(
    await screen.findByRole("button", {
      name: "Edit details: Current work",
    }),
  );
  const remove = screen.getByRole("button", { name: "Delete" });
  expect(remove).toHaveAttribute("aria-disabled", "true");
  expect(remove).toHaveAccessibleDescription(
    "Published in last week’s report. It can’t be deleted",
  );
  await user.click(remove);
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(saveDraft).not.toHaveBeenCalled();
});

it("opens every field at once and closes the window when its edit is discarded", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await user.click(await screen.findByRole("button", { name: "Edit details: Current work" }));
  const panel = screen.getByRole("dialog", { name: "Item" });
  expect(within(panel).getByRole("textbox", { name: /^Next step/ })).toBeVisible();
  expect(within(panel).getByRole("button", { name: "In progress" })).toBeVisible();
  expect(within(panel).queryByRole("radiogroup", { name: "Active week" })).toBeNull();
  expect(within(panel).getByRole("button", { name: "Move to next week" })).toBeVisible();
  expect(within(panel).getByLabelText("Report object")).toBeVisible();
  expect(within(panel).queryByRole("button", { name: "Details" })).toBeNull();
  await user.type(within(panel).getByRole("textbox", { name: /^Description/ }), " plus draft");
  await user.click(within(panel).getByRole("button", { name: "Cancel" }));
  const confirmation = await screen.findByRole("alertdialog", { name: "Discard changes?" });
  await user.click(within(confirmation).getByRole("button", { name: "Discard" }));
  await pollUntil(() => {
    expect(screen.getByRole("button", { name: "Edit details: Current work" })).toHaveFocus();
  });
  expect(screen.queryByRole("dialog")).toBeNull();
});

it(
  "changes the status of a fresh result immediately after saving it from the entry line",
  { timeout: 12_000 },
  async () => {
    const user = userEvent.setup();
    const saveDraft = saveWithIdentity();
    render(
      <Wrapper saveDraft={saveDraft}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );
    const input = await screen.findByRole("textbox", { name: currentEntry });
    expect(input).toHaveAttribute("placeholder", "What got done?");
    expect(screen.queryByRole("button", { name: currentEntry })).toBeNull();
    await user.type(input, "Review the draft{Enter}");
    await pollUntil(() => {
      expect(saveDraft).toHaveBeenCalledOnce();
    });
    await pollUntil(() => {
      expect(screen.getByRole("textbox", { name: currentEntry })).toHaveFocus();
    });
    expect(screen.getByRole("textbox", { name: currentEntry })).toHaveValue("");
    const status = await screen.findByRole("button", {
      name: "All statuses: Review the draft",
    });
    expect(status).toHaveAccessibleDescription(/^Done/);
    status.focus();
    await user.keyboard("{Enter}");
    expect(await screen.findByRole("menuitem", { name: "Done" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    await user.click(screen.getByRole("menuitem", { name: "In progress" }));
    expect(
      await screen.findByRole("button", {
        name: "All statuses: Review the draft",
      }),
    ).toHaveAccessibleDescription(/^In progress/);
    await user.click(await screen.findByRole("button", { name: "All statuses: Review the draft" }));
    expect(screen.getByRole("menuitem", { name: "In progress" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    await user.keyboard("{Escape}");
    await vi.waitFor(
      () => {
        expect(saveDraft).toHaveBeenCalledTimes(2);
      },
      {
        timeout: 8000,
      },
    );
    const created = (saveDraft.mock.calls[1]?.[0] as DraftRequest).items.filter(
      (item) => item.text === "Review the draft",
    );
    expect(created).toHaveLength(1);
    const first = (saveDraft.mock.calls[0]?.[0] as DraftRequest).items.find(
      (item) => item.text === "Review the draft",
    );
    expect(first?.stableId).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-7/u);
    expect(created[0]).toMatchObject({
      stableId: first?.stableId,
      workflowStatus: "in_progress",
    });
  },
);

it("keeps the same unit and week after serial keyboard entry", async () => {
  const user = userEvent.setup();
  const saveDraft = saveWithIdentity();
  render(
    <Wrapper saveDraft={saveDraft}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await user.type(
    await screen.findByRole("textbox", {
      name: "Plan something — Payments, Next week",
    }),
    "Prepare a draft",
  );
  await user.click(screen.getByRole("button", { name: "More details" }));
  const sheet = await screen.findByRole("dialog", {
    name: /Add to (This|Next) week/,
  });
  expect(within(sheet).getByRole("textbox", { name: /Description/ })).toHaveValue(
    "Prepare a draft",
  );
  expect(saveDraft).not.toHaveBeenCalled();
  expect(within(sheet).queryByRole("button", { name: "Save and add another" })).toBeNull();
  await user.click(within(sheet).getByRole("textbox", { name: /Description/ }));
  await user.keyboard("{Control>}{Shift>}{Enter}{/Shift}{/Control}");
  await pollUntil(() => {
    expect(saveDraft).toHaveBeenCalledOnce();
  });
  const saved = (saveDraft.mock.calls[0]?.[0] as DraftRequest).items.find(
    (item) => item.text === "Prepare a draft",
  );
  expect(saved).toMatchObject({ type: "next", projectId: PROJECT_ID });
  await pollUntil(() => {
    const nextForm = within(sheet).getByRole("form", {
      name: "Next week update for Payments",
    });
    const description = within(nextForm).getByRole("textbox", {
      name: /Description/,
    });
    expect(description).toHaveValue("");
    expect(description).toHaveFocus();
  });
});

it("edits a Next week record while preserving its hidden status and reason", async () => {
  const user = userEvent.setup();
  const saveDraft = saveWithIdentity();
  render(
    <Wrapper nextWorkflowStatus="paused" saveDraft={saveDraft}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await user.click(
    await screen.findByRole("button", {
      name: "Edit details: Next work",
    }),
  );
  expect(screen.queryByText("Waiting for access")).toBeNull();
  const details = await screen.findByRole("dialog", { name: "Item" });
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
  expect(within(details).queryByRole("button", { name: "Paused" })).toBeNull();
  expect(within(details).queryByRole("textbox", { name: /Pause reason/ })).toBeNull();
  await user.type(within(details).getByRole("textbox", { name: /Description/ }), " revised");
  await user.click(within(details).getByRole("button", { name: "Save" }));
  await pollUntil(() => {
    expect(saveDraft).toHaveBeenCalledOnce();
  });
  const edited = (saveDraft.mock.calls[0]?.[0] as DraftRequest).items.find(
    (item) => item.stableId === nextStableId,
  );
  expect(edited).toMatchObject({
    type: "next",
    text: "Next work revised",
    workflowStatus: "paused",
    pausedReason: "Waiting for access",
  });
  await user.click(
    await screen.findByRole("button", {
      name: "Edit details: Next work revised",
    }),
  );
  await user.click(screen.getByRole("button", { name: "Move to this week" }));
  expect(await screen.findByText("Waiting for access")).toBeVisible();
  await pollUntil(() => {
    expect(saveDraft).toHaveBeenCalledTimes(2);
  });
  const draft = saveDraft.mock.calls[1]?.[0] as DraftRequest;
  expect(draft.items.find((item) => item.stableId === nextStableId)).toMatchObject({
    workflowStatus: "paused",
    pausedReason: "Waiting for access",
  });
});
