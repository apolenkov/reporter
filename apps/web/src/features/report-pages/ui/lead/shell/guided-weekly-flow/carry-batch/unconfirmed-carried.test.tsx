import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { expect, it, vi } from "vitest";

import { LeadForm } from "../../lead-form-unfinished-save/lead-form";
import { CARRY_ITEM, carryRow, serverSortedSaveDraft } from "../../tests/guided-carry.fixtures";
import { REPORT_ID, Wrapper } from "../../tests/lead-status-overview.fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const STORED_CARRIED: ReportSectionReadModel["items"][number] = {
  ...CARRY_ITEM,
  id: "a0000000-0000-4000-8000-000000000076",
  carriedOver: true,
};

async function openCarryStep(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
  await screen.findByRole("navigation", { name: "Weekly report steps" });
  await user.click(screen.getByRole("button", { name: /^Last week/ }));
  return screen.findByTestId("guided-carry-step");
}

const destinationOf = (carryStep: HTMLElement, name: string): HTMLElement =>
  within(carryRow(carryStep, CARRY_ITEM.text)).getByRole("button", { name });

it("offers an unconfirmed carried record once, with This week already chosen", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper predecessorItem={CARRY_ITEM} additionalItems={[STORED_CARRIED]}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const carryStep = await openCarryStep(user);
  expect(await within(carryStep).findAllByText(CARRY_ITEM.text)).toHaveLength(1);
  expect(destinationOf(carryStep, "This week")).toHaveAttribute("aria-pressed", "true");
  expect(within(carryStep).getByRole("button", { name: "Apply" })).toBeDisabled();
  expect(screen.getByRole("button", { name: /^Last week/ })).toHaveAccessibleDescription(
    /1 carried/u,
  );
});

it("offers a plan of last week that carry-over placed in this week", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper
      predecessorItem={{ ...CARRY_ITEM, type: "next", workflowStatus: "planned" }}
      additionalItems={[STORED_CARRIED]}
    >
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const carryStep = await openCarryStep(user);
  expect(await within(carryStep).findAllByText(CARRY_ITEM.text)).toHaveLength(1);
  expect(destinationOf(carryStep, "This week")).toHaveAttribute("aria-pressed", "true");
  expect(destinationOf(carryStep, "Pause")).toBeEnabled();
});

it("shows this week's text and progress of a carried record, not last week's", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper
      predecessorItem={{ ...CARRY_ITEM, text: "Old result", workflowStatus: "planned" }}
      additionalItems={[STORED_CARRIED]}
    >
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const carryStep = await openCarryStep(user);
  const row = carryRow(carryStep, CARRY_ITEM.text);
  expect(within(row).getByText("In progress")).toBeVisible();
  expect(within(carryStep).queryByText("Old result")).toBeNull();
});

it("does not offer a carried record that already has a second row next week", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper
      predecessorItem={CARRY_ITEM}
      additionalItems={[
        STORED_CARRIED,
        { ...STORED_CARRIED, id: "a0000000-0000-4000-8000-000000000079", type: "next" },
      ]}
    >
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const carryStep = await openCarryStep(user);
  expect(
    within(carryStep).queryByRole("group", { name: `Destination: ${CARRY_ITEM.text}` }),
  ).toBeNull();
});

it.each([
  { status: "done" as const },
  { status: "paused" as const, pausedReason: "Waiting on vendor" },
  { nextStepText: "Plan the rollout" },
  { carriedOver: false },
])("does not offer a carried record the lead already decided: %o", async (decided) => {
  const { status, ...fields } = { status: "in_progress" as const, ...decided };
  const user = userEvent.setup();
  render(
    <Wrapper
      predecessorItem={CARRY_ITEM}
      additionalItems={[{ ...STORED_CARRIED, ...fields, workflowStatus: status }]}
    >
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const carryStep = await openCarryStep(user);
  expect(
    within(carryStep).queryByRole("group", { name: `Destination: ${CARRY_ITEM.text}` }),
  ).toBeNull();
});

it("moves an unconfirmed carried record to next week without a second row", async () => {
  const user = userEvent.setup();
  const saved: { current: ReportSectionReadModel | null } = { current: null };
  render(
    <Wrapper
      predecessorItem={CARRY_ITEM}
      additionalItems={[STORED_CARRIED]}
      saveDraft={serverSortedSaveDraft((next) => {
        saved.current = next;
      })}
    >
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const carryStep = await openCarryStep(user);
  await user.click(destinationOf(carryStep, "Next week"));
  await user.click(within(carryStep).getByRole("button", { name: "Apply" }));

  const summary = await within(carryStep).findByTestId("guided-carried-summary");
  await waitFor(() => {
    expect(summary).toHaveFocus();
  });
  expect(within(summary).getByText(CARRY_ITEM.text)).toBeVisible();
  expect(within(summary).getByText("In Next week")).toBeVisible();
  const rows = saved.current?.items.filter((item) => item.stableId === CARRY_ITEM.stableId);
  expect(rows).toHaveLength(1);
  expect(rows?.[0]).toMatchObject({ type: "next", carriedOver: false });
});

async function moveLastWeeksPlanToNextWeek(
  user: ReturnType<typeof userEvent.setup>,
): Promise<HTMLElement> {
  const carryStep = await openCarryStep(user);
  await user.click(destinationOf(carryStep, "Next week"));
  await user.click(within(carryStep).getByRole("button", { name: "Apply" }));
  return carryStep;
}

async function expectPlanInSummaryOnce(carryStep: HTMLElement): Promise<void> {
  const summary = await within(carryStep).findByTestId("guided-carried-summary");
  expect(within(summary).getByText("In Next week")).toBeVisible();
  expect(within(carryStep).getAllByText(CARRY_ITEM.text)).toHaveLength(1);
  expect(within(carryStep).queryByRole("button", { name: "Apply" })).toBeNull();
}

it("shows last week's plan in the summary after it is moved to next week", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper
      predecessorItem={{ ...CARRY_ITEM, type: "next" }}
      additionalItems={[STORED_CARRIED]}
      saveDraft={serverSortedSaveDraft()}
    >
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await expectPlanInSummaryOnce(await moveLastWeeksPlanToNextWeek(user));
});

it("shows last week's plan in the summary once a retried save stores it", async () => {
  const user = userEvent.setup();
  const store = serverSortedSaveDraft();
  const saveDraft = vi
    .fn(store)
    .mockImplementationOnce(() => Promise.reject(new Error("network unavailable")));
  render(
    <Wrapper
      predecessorItem={{ ...CARRY_ITEM, type: "next" }}
      additionalItems={[STORED_CARRIED]}
      saveDraft={saveDraft}
    >
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const carryStep = await moveLastWeeksPlanToNextWeek(user);
  await within(carryStep).findByTestId("guided-carry-failures");
  await user.click(screen.getByRole("button", { name: "Retry save" }));
  await expectPlanInSummaryOnce(carryStep);
});

const OWN_RECORD: ReportSectionReadModel["items"][number] = {
  ...CARRY_ITEM,
  id: "a0000000-0000-4000-8000-000000000081",
  stableId: "a0000000-0000-4000-8000-000000000082",
  text: "Prepare the rollout",
};

async function expectNextWeekStillChosen(carryStep: HTMLElement): Promise<void> {
  await waitFor(() => {
    expect(within(carryStep).getByRole("button", { name: "Apply" })).toBeEnabled();
  });
  expect(destinationOf(carryStep, "Next week")).toHaveAttribute("aria-pressed", "true");
}

async function applyDuringEarlierSave(
  user: ReturnType<typeof userEvent.setup>,
  saveDraft: ReturnType<typeof vi.fn<ReturnType<typeof serverSortedSaveDraft>>>,
): Promise<HTMLElement> {
  render(
    <Wrapper
      predecessorItem={CARRY_ITEM}
      additionalItems={[STORED_CARRIED, OWN_RECORD]}
      saveDraft={saveDraft}
    >
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await user.click(await screen.findByRole("button", { name: /^This and next/ }));
  await user.click(
    await screen.findByRole("button", { name: `${OWN_RECORD.text}: Edit text, This week` }),
  );
  await user.type(screen.getByRole("textbox", { name: "Edit item text" }), " today{Enter}");
  await waitFor(() => {
    expect(saveDraft).toHaveBeenCalledOnce();
  });
  return moveLastWeeksPlanToNextWeek(user);
}

it("keeps a choice whose apply was held back when the earlier save is stored", async () => {
  const user = userEvent.setup();
  const store = serverSortedSaveDraft();
  const release: { current: () => void } = { current: () => undefined };
  const saveDraft = vi.fn(store).mockImplementationOnce(async (input, current) => {
    await new Promise<void>((resolve) => {
      release.current = resolve;
    });
    return store(input, current);
  });
  const carryStep = await applyDuringEarlierSave(user, saveDraft);
  release.current();

  await expectNextWeekStillChosen(carryStep);
  await user.click(within(carryStep).getByRole("button", { name: "Apply" }));
  await expectPlanInSummaryOnce(carryStep);
});

it("keeps a choice whose apply was held back when the earlier save is retried", async () => {
  const user = userEvent.setup();
  const saveDraft = vi
    .fn(serverSortedSaveDraft())
    .mockImplementationOnce(() => Promise.reject(new Error("network unavailable")));
  const carryStep = await applyDuringEarlierSave(user, saveDraft);
  await user.click(await screen.findByRole("button", { name: "Retry save" }));
  await waitFor(() => {
    expect(saveDraft).toHaveBeenCalledTimes(2);
  });
  await expectNextWeekStillChosen(carryStep);
});

it("keeps a record stored by a retry in the summary after the next apply", async () => {
  const user = userEvent.setup();
  const other = {
    ...CARRY_ITEM,
    id: "a0000000-0000-4000-8000-000000000083",
    stableId: "a0000000-0000-4000-8000-000000000084",
    text: "Close the audit",
  };
  const saveDraft = vi
    .fn(serverSortedSaveDraft())
    .mockImplementationOnce(() => Promise.reject(new Error("network unavailable")));
  render(
    <Wrapper
      predecessorItems={[{ ...CARRY_ITEM, type: "next" }, other]}
      additionalItems={[STORED_CARRIED]}
      saveDraft={saveDraft}
    >
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const carryStep = await moveLastWeeksPlanToNextWeek(user);
  await within(carryStep).findByTestId("guided-carry-failures");
  await user.click(screen.getByRole("button", { name: "Retry save" }));
  await waitFor(() => {
    expect(within(carryStep).queryByTestId("guided-carry-failures")).toBeNull();
  });
  const row = carryRow(carryStep, other.text);
  await user.click(within(row).getByRole("button", { name: "This week" }));
  await user.click(within(carryStep).getByRole("button", { name: "Apply" }));

  const summary = await within(carryStep).findByTestId("guided-carried-summary");
  await waitFor(() => {
    expect(within(summary).getByText(other.text)).toBeVisible();
  });
  await expectPlanInSummaryOnce(carryStep);
});

it("names the records a refused save left unsaved and does not call them carried", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper
      predecessorItem={CARRY_ITEM}
      saveDraft={() => Promise.reject(new Error("network unavailable"))}
    >
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const carryStep = await openCarryStep(user);
  await user.click(destinationOf(carryStep, "Next week"));
  await user.click(within(carryStep).getByRole("button", { name: "Apply" }));

  expect(await within(carryStep).findByTestId("guided-carry-failures")).toHaveTextContent(
    `Not saved: «${CARRY_ITEM.text}»`,
  );
  expect(within(carryStep).queryByTestId("guided-carried-summary")).toBeNull();
});

it("shows a missing pause reason at its field and moves focus there", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper predecessorItem={CARRY_ITEM}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  const carryStep = await openCarryStep(user);
  await user.click(destinationOf(carryStep, "Pause"));
  const reason = within(carryStep).getByRole("textbox", { name: /Pause reason/ });
  expect(reason).not.toHaveAttribute("aria-invalid", "true");
  await user.click(within(carryStep).getByRole("button", { name: "Apply" }));

  await waitFor(() => {
    expect(reason).toHaveFocus();
  });
  expect(reason).toHaveAttribute("aria-invalid", "true");
  expect(reason).toHaveAccessibleDescription(/reason/i);
});
