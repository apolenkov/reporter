import { render, screen } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { expect, it, vi } from "vitest";

import { KeyboardCommandsProvider } from "../../../../../keyboard-commands";
import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import {
  pollUntil,
  PROJECT_ID,
  REPORT_ID,
  SECOND_PROJECT_ID,
  Wrapper,
} from "./lead-status-overview.fixtures";

// 99 characters, five Enter and seven presses for the jump to the next-week field.
const KEY_PRESSES = 111;

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

function extraPlan(index: number): ReportSectionReadModel["items"][number] {
  const suffix = String(100 + index).padStart(12, "0");
  return {
    id: `a0000000-0000-4000-8000-${suffix}`,
    stableId: `b0000000-0000-4000-8000-${suffix}`,
    projectId: PROJECT_ID,
    activityId: null,
    type: "next",
    text: `Existing plan ${String(index)}`,
    tag: "delivery",
    workflowStatus: "planned",
    pausedReason: null,
    carriedOver: false,
    stageNames: ["Development"],
  };
}

type DraftRequest = Pick<ReportSectionReadModel, "items" | "version">;

function saveWithIdentity() {
  let created = 0;
  return vi.fn((input: unknown, current: ReportSectionReadModel) => {
    const draft = input as DraftRequest;
    created += 1;
    const suffix = String(200 + created).padStart(12, "0");
    return Promise.resolve({
      ...current,
      version: draft.version + 1,
      items: draft.items.map((item) =>
        item.stableId
          ? item
          : {
              ...item,
              id: `c0000000-0000-4000-8000-${suffix}`,
              stableId: `d0000000-0000-4000-8000-${suffix}`,
            },
      ),
    });
  });
}

async function addRecords(
  user: UserEvent,
  saveDraft: ReturnType<typeof saveWithIdentity>,
  { entry, texts, savedBefore }: { entry: string; texts: string[]; savedBefore: number },
) {
  for (const [offset, text] of texts.entries()) {
    const expectedSaves = savedBefore + offset + 1;
    await user.keyboard(text);
    await user.keyboard("{Enter}");
    await pollUntil(() => {
      expect(saveDraft).toHaveBeenCalledTimes(expectedSaves);
    });
    await pollUntil(() => {
      const field = screen.getByRole("textbox", { name: entry });
      expect(field).toHaveValue("");
      expect(field).toHaveFocus();
    });
  }
}

async function quickJumpToNextWeek(user: UserEvent, entry: string) {
  await user.keyboard("{Control>}k{/Control}");
  const dialog = await screen.findByRole("dialog");
  expect(dialog).toBeVisible();
  await user.keyboard("ana");
  expect(screen.getAllByRole("option")).toHaveLength(2);
  await user.keyboard("{ArrowDown}{Enter}");
  await pollUntil(() => {
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  await pollUntil(() => {
    expect(screen.getByRole("textbox", { name: entry })).toHaveFocus();
  });
}

async function addRecordsAcrossWeeks(
  user: UserEvent,
  saveDraft: ReturnType<typeof saveWithIdentity>,
): Promise<string[]> {
  const currentEntry = "Add what happened — Payments, This week";
  await pollUntil(() => {
    expect(screen.getByRole("textbox", { name: currentEntry })).toHaveFocus();
  });
  const currentTexts = ["Keyboard record one", "Keyboard record two", "Keyboard record three"];
  await addRecords(user, saveDraft, { entry: currentEntry, texts: currentTexts, savedBefore: 0 });
  const nextEntry = "Plan something — Analytics, Next week";
  await quickJumpToNextWeek(user, nextEntry);
  const nextTexts = ["Next week record one", "Next week record two"];
  await addRecords(user, saveDraft, {
    entry: nextEntry,
    texts: nextTexts,
    savedBefore: currentTexts.length,
  });
  return [...currentTexts, ...nextTexts];
}

function expectSaved(saveDraft: ReturnType<typeof saveWithIdentity>, texts: string[]) {
  const allSaved = saveDraft.mock.calls.at(-1)?.[0] as {
    readonly items: ReportSectionReadModel["items"];
  };
  for (const text of texts) {
    expect(allSaved.items.some((item) => item.text === text)).toBe(true);
  }
}

it("adds five records across two weeks and jumps straight to the next-week field", async () => {
  const user = userEvent.setup();
  const saveDraft = saveWithIdentity();
  const extraItems = Array.from({ length: 10 }, (_, index) => extraPlan(index + 1));
  render(
    <Wrapper inputProvider saveDraft={saveDraft} additionalItems={extraItems}>
      <KeyboardCommandsProvider>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </KeyboardCommandsProvider>
    </Wrapper>,
  );
  let keyPresses = 0;
  const count = () => {
    keyPresses += 1;
  };
  document.addEventListener("keydown", count, true);
  try {
    expectSaved(saveDraft, await addRecordsAcrossWeeks(user, saveDraft));
    expect(keyPresses).toBe(KEY_PRESSES);
  } finally {
    document.removeEventListener("keydown", count, true);
  }
}, 90_000);

function readyItem(): ReportSectionReadModel["items"][number] {
  return {
    ...extraPlan(1),
    projectId: SECOND_PROJECT_ID,
    type: "current",
    stageNames: ["Analysis"],
  };
}

it("submits from the header with two presses of the same button", async () => {
  const user = userEvent.setup();
  render(
    <Wrapper inputProvider additionalItems={[readyItem()]}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await screen.findByTestId("overview-save-state");
  const submit = screen.getByTestId("lead-completion-submit");
  expect(submit).toHaveAccessibleName("Submit");
  expect(submit.querySelector('[data-reserve-label="What to fix"]')).toBeInTheDocument();
  submit.focus();
  await user.keyboard("{Enter}");
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(submit).toHaveFocus();
  await user.keyboard("{Enter}");
  expect(await screen.findByRole("alertdialog", { name: "Confirm submission" })).toBeVisible();
}, 30_000);
