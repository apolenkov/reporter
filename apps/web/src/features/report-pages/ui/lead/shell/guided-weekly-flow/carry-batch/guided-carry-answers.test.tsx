import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import type { LeadOpenWorkHistoryOccurrence, ReportSectionReadModel } from "@weeklyreport/shared";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";

import { LeadForm } from "../../lead-form-unfinished-save/lead-form";
import {
  answerField,
  CARRY_ITEM,
  carryRow,
  choose,
  markedField,
  openWorkOf,
  planServer,
  queryAnswerFields,
  type ResolvePlan,
  serverSortedSaveDraft,
} from "../../tests/guided-carry.fixtures";
import {
  PREDECESSOR_REPORT_ID,
  REPORT_ID,
  Wrapper,
} from "../../tests/lead-status-overview.fixtures";

vi.mock("next/navigation", () => ({
  usePathname: () => `/reporter/report/${REPORT_ID}`,
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

type Item = ReportSectionReadModel["items"][number];

const ANSWERS = [
  "Done",
  "Continue this week",
  "Move to next week",
  "Paused…",
  "Won’t do…",
] as const;
const REASON = "Waiting on the vendor";

function work(index: number, text: string, overrides: Partial<Item> = {}): Item {
  return {
    ...CARRY_ITEM,
    id: `a0000000-0000-4000-8000-0000000006${String(index)}1`,
    stableId: `a0000000-0000-4000-8000-0000000006${String(index)}2`,
    text,
    ...overrides,
  };
}
const UNFINISHED = work(1, "Finish gateway migration");
const PLANNED = work(2, "Ship the importer", { type: "next", workflowStatus: "planned" });
const OLDER = work(3, "Harden payout retries", { type: "next", workflowStatus: "postponed" });
const AUTO_CARRIED: Item = {
  ...UNFINISHED,
  id: "a0000000-0000-4000-8000-000000000699",
  carriedOver: true,
};

function savingServer() {
  const saved: ReportSectionReadModel[] = [];
  const saveDraft = vi.fn(
    serverSortedSaveDraft((section) => {
      saved.push(section);
    }),
  );
  return { saved, saveDraft };
}

async function openStep(options: Omit<ComponentProps<typeof Wrapper>, "children">) {
  const user = userEvent.setup();
  render(
    <Wrapper {...options}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await user.click(await screen.findByRole("button", { name: /^Last week/ }));
  return { user, step: await screen.findByTestId("guided-carry-step") };
}

async function answer(user: UserEvent, text: string, verdict: string): Promise<void> {
  await waitFor(() => {
    expect(answerField(text)).toBeEnabled();
  });
  await choose(user, answerField(text), verdict);
  if (!verdict.endsWith("…")) return;
  await user.type(await screen.findByRole("textbox", { name: new RegExp(text, "u") }), REASON);
  await user.click(screen.getByRole("button", { name: "Save" }));
}

const listed = (step: HTMLElement): (string | undefined)[] =>
  within(step)
    .queryAllByRole("list", { name: "Unfinished items from last week" })
    .flatMap((list) => [...list.children])
    .map((row) => row.querySelector("p")?.textContent);

async function expectAnswered(step: HTMLElement, text: string, pill: string): Promise<void> {
  const summary = await within(step).findByTestId("guided-carried-summary");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(listed(step)).not.toContain(text);
  const row = within(summary).getByText(text).closest("li");
  expect(row).toHaveTextContent(pill);
}

describe("the one list of last week", () => {
  it("asks every work the same question with the same answers and no subheadings", async () => {
    const { user, step } = await openStep({
      predecessorItems: [UNFINISHED, PLANNED],
      openWork: [openWorkOf(OLDER)],
    });
    await within(step).findByText(OLDER.text);
    expect(listed(step)).toEqual([UNFINISHED.text, PLANNED.text, OLDER.text]);
    expect(within(step).queryAllByRole("heading", { level: 3 })).toHaveLength(0);
    expect(within(step).queryByRole("button", { name: "Apply" })).toBeNull();
    for (const { text } of [UNFINISHED, PLANNED, OLDER]) {
      expect(within(step).getByRole("checkbox", { name: `Mark: ${text}` })).toBeEnabled();
      await user.click(answerField(text));
      expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(ANSWERS);
      await user.keyboard("{Escape}");
    }
    expect(step).toHaveTextContent("Each answer is saved at once.");
  });

  it("keeps each separator of a row with the fact before it", async () => {
    const { step } = await openStep({ predecessorItem: UNFINISHED });
    const parts = [...(step.querySelector("p.flex-wrap")?.children ?? [])];
    expect(parts.length).toBeGreaterThan(2);
    for (const part of parts.slice(0, -1)) expect(part.textContent).toMatch(/\u00A0·$/u);
    expect(parts.at(-1)?.textContent).not.toContain("·");
  });

  it("offers a work of a lost stage its reason and the full form instead of the question", async () => {
    const lost = work(4, "Run payment regression", { stageNames: ["Testing"] });
    const { user, step } = await openStep({
      predecessorItem: lost,
      openWork: [
        openWorkOf(lost, {
          reportId: PREDECESSOR_REPORT_ID,
          start: "2026-08-24",
          end: "2026-08-30",
        }),
      ],
    });
    const row = carryRow(step, lost.text);
    expect(within(row).getByText("Testing is not in your stages this week")).toBeVisible();
    expect(within(row).queryByRole("checkbox")).toBeNull();
    await user.click(await within(row).findByRole("button", { name: /^Continue work/u }));
    expect(await screen.findByRole("form", { name: "Resolve plan" })).toBeVisible();
  });
});

const SOURCES: Record<
  string,
  { readonly item: Item; readonly openWork?: LeadOpenWorkHistoryOccurrence }
> = {
  "unfinished work of last week": { item: UNFINISHED },
  "a plan for last week": { item: PLANNED },
  "an older open work": { item: OLDER, openWork: openWorkOf(OLDER) },
};
const EXPECTED = {
  Done: { outcome: "done", pill: "Done" },
  "Continue this week": { outcome: "continue", pill: "In This week" },
  "Move to next week": { outcome: "plan_next", pill: "In Next week" },
  "Paused…": { outcome: "continue", pill: "In Pause" },
  "Won’t do…": { outcome: "wont_do", pill: "Won't do" },
} as const;

describe("one answer, one save", () => {
  it.each(
    Object.keys(SOURCES).flatMap((source) => ANSWERS.map((verdict) => ({ source, verdict }))),
  )("writes $verdict for $source", async ({ source, verdict }) => {
    const { item, openWork } = SOURCES[source] ?? { item: UNFINISHED };
    const { saved, saveDraft } = savingServer();
    const resolvePlan = planServer([item]);
    const { user, step } = await openStep({
      predecessorItems: openWork ? [] : [item],
      ...(openWork ? { openWork: [openWork] } : {}),
      saveDraft,
      resolvePlan,
    });
    await within(step).findByText(item.text);
    await answer(user, item.text, verdict);

    await expectAnswered(step, item.text, EXPECTED[verdict].pill);
    expect(resolvePlan).toHaveBeenCalledOnce();
    expect(resolvePlan.mock.calls[0]?.[0]).toMatchObject({
      source: {
        kind: "prior",
        reportId: openWork?.reportId ?? PREDECESSOR_REPORT_ID,
        recordId: item.id,
      },
      outcome: EXPECTED[verdict].outcome,
      ...(verdict === "Won’t do…" ? { reason: REASON } : {}),
    });
    if (verdict !== "Paused…") {
      expect(saveDraft).not.toHaveBeenCalled();
      return;
    }
    expect(saveDraft).toHaveBeenCalledOnce();
    expect(saved[0]?.items.filter((row) => row.stableId === item.stableId)).toEqual([
      expect.objectContaining({
        type: "current",
        workflowStatus: "paused",
        pausedReason: REASON,
        carriedOver: false,
      }),
    ]);
  });

  it.each([
    ["Done", { type: "current", workflowStatus: "done" }],
    ["Continue this week", { type: "current", workflowStatus: "in_progress" }],
    ["Move to next week", { type: "next", workflowStatus: "planned" }],
    ["Paused…", { type: "current", workflowStatus: "paused", pausedReason: REASON }],
  ] as const)("corrects the automatically carried record with %s", async (verdict, expected) => {
    const { saved, saveDraft } = savingServer();
    const resolvePlan = planServer([]);
    const { user, step } = await openStep({
      predecessorItem: UNFINISHED,
      additionalItems: [AUTO_CARRIED],
      saveDraft,
      resolvePlan,
    });
    await answer(user, UNFINISHED.text, verdict);

    await expectAnswered(step, UNFINISHED.text, EXPECTED[verdict].pill);
    expect(resolvePlan).not.toHaveBeenCalled();
    expect(saveDraft).toHaveBeenCalledOnce();
    expect(saved[0]?.items.filter((row) => row.stableId === UNFINISHED.stableId)).toEqual([
      expect.objectContaining({ ...expected, carriedOver: false }),
    ]);
  });

  it("closes the automatically carried record itself with Won't do", async () => {
    const resolvePlan = planServer([]);
    const { user, step } = await openStep({
      predecessorItem: UNFINISHED,
      additionalItems: [AUTO_CARRIED],
      resolvePlan,
    });
    await answer(user, UNFINISHED.text, "Won’t do…");
    await expectAnswered(step, UNFINISHED.text, "Won't do");
    expect(resolvePlan.mock.calls[0]?.[0]).toMatchObject({
      source: { kind: "current", recordId: AUTO_CARRIED.id },
      outcome: "wont_do",
      reason: REASON,
    });
  });

  it.each([
    ["paused by the lead", { workflowStatus: "paused", pausedReason: "Waiting on access" }],
    ["paused by the calendar", { workflowStatus: "planned" }],
  ] as const)("resumes an older work %s with Continue", async (_, state) => {
    const paused = { ...OLDER, type: "current" as const, ...state };
    const resolvePlan = planServer([paused]);
    const { user, step } = await openStep({ openWork: [openWorkOf(paused)], resolvePlan });
    const row = carryRow(await screen.findByTestId("guided-carry-step"), paused.text);
    expect(row).toHaveTextContent(/Pause reason: /u);
    await answer(user, paused.text, "Continue this week");
    await expectAnswered(step, paused.text, "In This week");
    expect(resolvePlan.mock.calls[0]?.[0]).toMatchObject({ outcome: "continue" });
  });

  it("asks for a reason first and writes nothing without one", async () => {
    const resolvePlan = planServer([UNFINISHED]);
    const { user } = await openStep({ predecessorItem: UNFINISHED, resolvePlan });
    await choose(user, answerField(UNFINISHED.text), "Paused…");
    await user.click(await screen.findByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toBeVisible();
    expect(resolvePlan).not.toHaveBeenCalled();
  });
});

describe("a row leaves only with a confirmed save", () => {
  it("stays disabled in the list while its answer is written, and is written once", async () => {
    const store = serverSortedSaveDraft();
    const held = Promise.withResolvers<undefined>();
    const saveDraft = vi.fn<typeof store>(async (input, current) => {
      await held.promise;
      return store(input, current);
    });
    const { user, step } = await openStep({
      predecessorItem: UNFINISHED,
      additionalItems: [AUTO_CARRIED],
      saveDraft,
    });
    await answer(user, UNFINISHED.text, "Move to next week");
    await waitFor(() => {
      expect(saveDraft).toHaveBeenCalledOnce();
    });
    expect(listed(step)).toEqual([UNFINISHED.text]);
    expect(answerField(UNFINISHED.text)).toBeDisabled();
    expect(within(step).queryByTestId("guided-carried-summary")).toBeNull();

    held.resolve(undefined);
    await expectAnswered(step, UNFINISHED.text, "In Next week");
    expect(saveDraft).toHaveBeenCalledOnce();
  });

  it("says in the row that the answer was not saved, and lets it go once a retry stores it", async () => {
    const saveDraft = vi
      .fn(serverSortedSaveDraft())
      .mockImplementationOnce(() => Promise.reject(new Error("network unavailable")));
    const { user, step } = await openStep({
      predecessorItem: { ...UNFINISHED, type: "next" },
      additionalItems: [AUTO_CARRIED],
      saveDraft,
    });
    await answer(user, UNFINISHED.text, "Move to next week");
    expect(await within(carryRow(step, UNFINISHED.text)).findByRole("alert")).toHaveTextContent(
      "Your answer is kept: press Retry save.",
    );
    expect(listed(step)).toEqual([UNFINISHED.text]);
    expect(within(step).queryByTestId("guided-carried-summary")).toBeNull();
    await waitFor(() => {
      expect(answerField(UNFINISHED.text)).toHaveFocus();
    });

    await user.click(screen.getByRole("button", { name: "Retry save" }));
    await expectAnswered(step, UNFINISHED.text, "In Next week");
    expect(queryAnswerFields()).toHaveLength(0);
  });

  it("asks to repeat an earlier unsaved change before it writes an answer", async () => {
    const saveDraft = vi
      .fn(serverSortedSaveDraft())
      .mockImplementationOnce(() => Promise.reject(new Error("network unavailable")));
    const resolvePlan = planServer([PLANNED]);
    const { user, step } = await openStep({
      predecessorItems: [UNFINISHED, PLANNED],
      additionalItems: [AUTO_CARRIED],
      saveDraft,
      resolvePlan,
    });
    await answer(user, UNFINISHED.text, "Done");
    await within(carryRow(step, UNFINISHED.text)).findByRole("alert");
    await answer(user, PLANNED.text, "Done");
    expect(await within(carryRow(step, PLANNED.text)).findByRole("alert")).toHaveTextContent(
      "Press Retry save, then answer again.",
    );
    expect(resolvePlan).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Retry save" }));
    await expectAnswered(step, UNFINISHED.text, "Done");
    await answer(user, PLANNED.text, "Done");
    await expectAnswered(step, PLANNED.text, "Done");
    expect(resolvePlan).toHaveBeenCalledOnce();
  });

  it("keeps the reason of a refused answer in its field", async () => {
    const resolvePlan = vi.fn(() => Promise.reject(new Error("Network unavailable")));
    const { user } = await openStep({ predecessorItem: UNFINISHED, resolvePlan });
    await answer(user, UNFINISHED.text, "Won’t do…");
    expect(await screen.findByRole("alert")).toBeVisible();
    expect(screen.getByRole("textbox", { name: new RegExp(UNFINISHED.text, "u") })).toHaveValue(
      REASON,
    );
  });
});

describe("the cursor after an answer", () => {
  const NEXT_ROW = work(5, "Review telemetry");

  it("goes to the next row, then to the summary", async () => {
    const { user, step } = await openStep({
      predecessorItems: [UNFINISHED, NEXT_ROW],
      resolvePlan: planServer([UNFINISHED, NEXT_ROW]),
    });
    await answer(user, UNFINISHED.text, "Done");
    await waitFor(() => {
      expect(answerField(NEXT_ROW.text)).toHaveFocus();
    });
    await answer(user, NEXT_ROW.text, "Paused…");
    await waitFor(() => {
      expect(within(step).getByTestId("guided-carried-summary")).toHaveFocus();
    });
  });

  it("stays in the field the lead has moved to meanwhile", async () => {
    const held = Promise.withResolvers<undefined>();
    const server = planServer([UNFINISHED, NEXT_ROW]);
    const { user, step } = await openStep({
      predecessorItems: [UNFINISHED, NEXT_ROW],
      resolvePlan: vi.fn<ResolvePlan>(async (input, section) => {
        await held.promise;
        return server(input, section);
      }),
    });
    await answer(user, UNFINISHED.text, "Done");
    const mark = within(step).getByRole("checkbox", { name: `Mark: ${NEXT_ROW.text}` });
    await user.click(mark);
    held.resolve(undefined);
    await expectAnswered(step, UNFINISHED.text, "Done");
    expect(mark).toHaveFocus();
  });
});

describe("one answer for the marked works", () => {
  const WORKS = [UNFINISHED, work(6, "Second work"), work(7, "Third work")];
  const inFlight = { now: 0, most: 0 };

  function countingServer(refuse?: string) {
    inFlight.now = 0;
    inFlight.most = 0;
    const server = planServer(WORKS);
    return vi.fn<ResolvePlan>(async (input, section) => {
      inFlight.now += 1;
      inFlight.most = Math.max(inFlight.most, inFlight.now);
      await Promise.resolve();
      inFlight.now -= 1;
      const { recordId } = (input as { source: { recordId: string } }).source;
      if (recordId === refuse) throw new Error("Network unavailable");
      return server(input, section);
    });
  }
  const writtenIds = (server: ReturnType<typeof countingServer>) =>
    server.mock.calls.map(([input]) => (input as { source: { recordId: string } }).source.recordId);

  it("offers only the answers without a reason and waits for a mark", async () => {
    const { user, step } = await openStep({ predecessorItems: WORKS });
    expect(
      within(step).queryByRole("button", { name: /^One answer for the marked works/u }),
    ).toBeNull();
    const all = within(step).getByRole("checkbox", { name: "Select all" });
    await user.click(all);
    expect(within(step).getByTestId("guided-marked-count")).toHaveTextContent("3 marked");
    await user.click(markedField());
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(
      ANSWERS.slice(0, 3),
    );
    await user.keyboard("{Escape}");
    await user.click(all);
    expect(within(step).getByTestId("guided-marked-count")).toHaveTextContent("0 marked");
    expect(
      within(step).queryByRole("button", { name: /^One answer for the marked works/u }),
    ).toBeNull();
  });

  it("marks paused and automatically carried works, but none of a lost stage", async () => {
    const { user, step } = await openStep({
      predecessorItems: [
        UNFINISHED,
        work(6, "Paused work", { workflowStatus: "paused", pausedReason: "Waiting on access" }),
        work(7, "Work of a lost stage", { stageNames: ["Testing"] }),
      ],
      additionalItems: [AUTO_CARRIED],
    });
    await user.click(within(step).getByRole("checkbox", { name: "Select all" }));
    expect(within(step).getByTestId("guided-marked-count")).toHaveTextContent("2 marked");
    expect(within(step).queryByRole("checkbox", { name: "Mark: Work of a lost stage" })).toBeNull();
  });

  it("writes the marked works one at a time and leaves the others", async () => {
    const resolvePlan = countingServer();
    const { user, step } = await openStep({ predecessorItems: WORKS, resolvePlan });
    for (const text of [WORKS[0]?.text, WORKS[2]?.text])
      await user.click(within(step).getByRole("checkbox", { name: `Mark: ${text ?? ""}` }));
    await choose(user, markedField(), "Continue this week");
    await waitFor(() => {
      expect(listed(step)).toEqual(["Second work"]);
    });
    expect(writtenIds(resolvePlan)).toEqual([WORKS[0]?.id, WORKS[2]?.id]);
    expect(inFlight.most).toBe(1);
    expect(within(step).getByTestId("guided-marked-count")).toHaveTextContent("0 marked");
    await waitFor(() => {
      expect(answerField("Second work")).toHaveFocus();
    });
  });

  it("stops at a refusal, names the work and keeps the other marks", async () => {
    const refused = WORKS[1];
    const resolvePlan = countingServer(refused?.id);
    const { user, step } = await openStep({ predecessorItems: WORKS, resolvePlan });
    await user.click(within(step).getByRole("checkbox", { name: "Select all" }));
    await choose(user, markedField(), "Done");

    expect(await within(step).findByTestId("guided-carry-failures")).toHaveTextContent(
      "Not saved: “Second work”.",
    );
    expect(listed(step)).toEqual(["Second work", "Third work"]);
    expect(writtenIds(resolvePlan)).toEqual([WORKS[0]?.id, refused?.id]);
    expect(within(step).getByTestId("guided-marked-count")).toHaveTextContent("2 marked");
    await expectAnswered(step, UNFINISHED.text, "Done");

    await answer(user, "Third work", "Done");
    await waitFor(() => {
      expect(within(step).queryByTestId("guided-carry-failures")).toBeNull();
    });
  });
});
