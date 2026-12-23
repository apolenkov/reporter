import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

// The same path took this many presses before quick jump existed.
const KEY_PRESSES_WITHOUT_QUICK_JUMP = 133;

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

it("adds five records across two weeks with the keyboard in fewer presses than without quick jump", async () => {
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
    const currentEntry = "Add what happened — Payments, This week";
    await pollUntil(() =>
      expect(screen.getByRole("textbox", { name: currentEntry })).toHaveFocus(),
    );
    const currentTexts = ["Keyboard record one", "Keyboard record two", "Keyboard record three"];
    for (const [index, text] of currentTexts.entries()) {
      await user.keyboard(text);
      await user.keyboard("{Enter}");
      await pollUntil(() => expect(saveDraft).toHaveBeenCalledTimes(index + 1));
      await pollUntil(() => {
        const field = screen.getByRole("textbox", { name: currentEntry });
        expect(field).toHaveValue("");
        expect(field).toHaveFocus();
      });
    }
    const nextEntry = "Plan something — Analytics, Next week";
    await user.keyboard("{Control>}k{/Control}");
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toBeVisible();
    await user.keyboard("ana");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    await user.keyboard("{Enter}");
    await pollUntil(() => expect(screen.queryByRole("dialog")).toBeNull());
    await pollUntil(() => expect(document.activeElement?.id).toBe(`product:${SECOND_PROJECT_ID}`));
    let tabs = 0;
    while (!(
      document.activeElement instanceof HTMLTextAreaElement &&
      document.activeElement.getAttribute("aria-label") === nextEntry
    )) {
      if (tabs > 80) throw new Error("Could not reach the next-week entry with Tab");
      await user.tab();
      tabs += 1;
    }
    const nextTexts = ["Next week record one", "Next week record two"];
    for (const [offset, text] of nextTexts.entries()) {
      const expectedSaves = currentTexts.length + offset + 1;
      await user.keyboard(text);
      await user.keyboard("{Enter}");
      await pollUntil(() => expect(saveDraft).toHaveBeenCalledTimes(expectedSaves));
      await pollUntil(() => {
        const field = screen.getByRole("textbox", { name: nextEntry });
        expect(field).toHaveValue("");
        expect(field).toHaveFocus();
      });
    }
    const allSaved = saveDraft.mock.calls.at(-1)?.[0] as {
      readonly items: ReportSectionReadModel["items"];
    };
    for (const text of [...currentTexts, ...nextTexts]) {
      expect(allSaved.items.some((item) => item.text === text)).toBe(true);
    }
    expect(keyPresses).toBeLessThan(KEY_PRESSES_WITHOUT_QUICK_JUMP);
  } finally {
    document.removeEventListener("keydown", count, true);
  }
}, 90_000);
