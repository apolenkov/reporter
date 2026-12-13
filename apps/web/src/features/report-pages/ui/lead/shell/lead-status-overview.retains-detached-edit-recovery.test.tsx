import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TRPCClientError } from "@trpc/client";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { toast } from "sonner";
import { describe, expect, it, vi } from "vitest";

import {
  chooseDirectMove,
  echoSaveDraft,
  itemPreview,
  openItemEditor,
  openMoveMenu,
  pollUntil,
  REPORT_ID,
  SECOND_PROJECT_ID,
  Wrapper,
} from "./__tests__/lead-status-overview.fixtures";
import { LeadForm } from "./lead-form";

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

describe("LeadForm Overview", () => {
  it("retains detached edit recovery when the restorative write also fails", async () => {
    const user = userEvent.setup();
    const saveDraft = vi.fn(() =>
      Promise.reject(new Error("network unavailable")),
    );
    render(
      <Wrapper saveDraft={saveDraft}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );
    await openItemEditor(user, "Current work");
    const description = screen.getByRole("textbox", { name: /Description/ });
    await user.clear(description);
    await user.type(description, "Never saved text");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(
      await screen.findByText(
        "Save failed. Your update is still here; try saving again.",
      ),
    ).toBeInTheDocument();
    // The editor stays open and the retry path keeps the typed text.
    expect(screen.getByRole("textbox", { name: /Description/ })).toHaveValue(
      "Never saved text",
    );

    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Discard" }));

    const recovery = await screen.findByRole("region", {
      name: "Unsaved update recovery",
    });
    expect(recovery).toHaveTextContent("Never saved text");
    expect(recovery).toHaveTextContent("restoration was not confirmed");
    expect(
      screen.getByRole("button", { name: /^Submit\b/, hidden: true }),
    ).toHaveAttribute("aria-disabled", "true");
    expect(saveDraft).toHaveBeenCalledTimes(2);
  });

  it("disables the header Retry while a failed Save update is still open", async () => {
    const user = userEvent.setup();
    const saveDraft = vi.fn(() =>
      Promise.reject(new Error("network unavailable")),
    );
    render(
      <Wrapper saveDraft={saveDraft}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );
    await openItemEditor(user, "Current work");
    await user.type(screen.getByLabelText(/Description \*/i), " unsaved");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText(
      "Save failed. Your update is still here; try saving again.",
    );
    expect(
      screen.getByRole("button", { name: "Retry save", hidden: true }),
    ).toHaveAttribute("aria-disabled", "true");
  });

  it("retains detached create recovery when its restorative write fails", async () => {
    const user = userEvent.setup();
    const saveDraft = vi.fn(() =>
      Promise.reject(new Error("network unavailable")),
    );
    render(
      <Wrapper saveDraft={saveDraft}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );
    await user.type(
      await screen.findByRole("textbox", {
        name: "Add what happened — Payments, This week",
      }),
      "Phantom item",
    );
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(
      await screen.findByText(
        "Save failed. Your update is still here; try saving again.",
      ),
    ).toBeInTheDocument();
    const board = within(screen.getByTestId("status-overview"));
    expect(board.getAllByText("Phantom item").length).toBeGreaterThan(0);

    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Discard" }));

    const recovery = await screen.findByRole("region", {
      name: "Unsaved update recovery",
    });
    expect(recovery).toHaveTextContent("Phantom item");
    expect(recovery).toHaveTextContent("restoration was not confirmed");
    expect(saveDraft).toHaveBeenCalledTimes(2);
    expect(board.queryAllByText("Phantom item")).toHaveLength(0);
  });

  it("accepts a saved parent change as the new editor baseline", async () => {
    const user = userEvent.setup();
    render(
      <Wrapper>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );
    await openItemEditor(user, "Current work");
    // "Edit details" is also the row's menu label; scope to the editor form.
    const editor = screen.getByRole("form", {
      name: "This week update for Payments",
    });
    await user.click(within(editor).getByText("Edit details"));
    await user.selectOptions(
      screen.getByLabelText("Product"),
      `product:${SECOND_PROJECT_ID}`,
    );
    await user.click(screen.getByRole("button", { name: "Save" }));

    await pollUntil(() =>
      expect(
        screen.queryByRole("form", {
          name: "This week update for Analytics",
        }),
      ).not.toBeInTheDocument(),
    );
    expect(
      screen.queryByRole("region", { name: "Unsaved update recovery" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "Edit details: Current work",
      }),
    ).toHaveFocus();
  });

  it("retries a failed parent-change save against the submitted parent", async () => {
    const user = userEvent.setup();
    let attempt = 0;
    const saveDraft = vi.fn(
      (input: unknown, current: ReportSectionReadModel) => {
        attempt += 1;
        if (attempt === 1) return Promise.reject(new Error("network failure"));
        const request = input as {
          readonly version: number;
          readonly items: ReportSectionReadModel["items"];
        };
        return Promise.resolve({
          ...current,
          version: request.version + 1,
          items: request.items,
        });
      },
    );
    render(
      <Wrapper saveDraft={saveDraft}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );
    await openItemEditor(user, "Current work");
    const editor = screen.getByRole("form", {
      name: "This week update for Payments",
    });
    await user.click(within(editor).getByText("Edit details"));
    await user.selectOptions(
      screen.getByLabelText("Product"),
      `product:${SECOND_PROJECT_ID}`,
    );
    await user.click(screen.getByRole("button", { name: "Save" }));

    expect(
      await screen.findByText(
        "Save failed. Your update is still here; try saving again.",
      ),
    ).toBeVisible();
    expect(
      screen.queryByRole("region", { name: "Unsaved update recovery" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("form", { name: "This week update for Analytics" }),
    ).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Save" }));

    await pollUntil(() => expect(saveDraft).toHaveBeenCalledTimes(2));
    await pollUntil(() =>
      expect(
        screen.queryByRole("form", {
          name: "This week update for Analytics",
        }),
      ).not.toBeInTheDocument(),
    );
  });

  it("moves a Current item to next week in one action through the ordinary autosave", async () => {
    const saveDraft = echoSaveDraft();
    render(
      <Wrapper saveDraft={saveDraft}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );

    const { saved } = await chooseDirectMove(
      "Current work",
      "next week",
      saveDraft,
    );
    const movedStableId = "a0000000-0000-4000-8000-000000000011";
    const moved = saved.find((item) => item.text === "Current work");
    expect(moved).toMatchObject({
      id: "a0000000-0000-4000-8000-000000000010",
      stableId: movedStableId,
      type: "next",
      text: "Current work",
      workflowStatus: "in_progress",
      carriedOver: false,
      nextStepText: null,
    });
    // Placement changes, the occurrence does not: the same record is no longer
    // Current and no second occurrence is synthesized for the lineage.
    expect(
      saved.filter((item) => item.stableId === movedStableId),
    ).toHaveLength(1);
    expect(
      saved.filter(
        (item) => item.type === "current" && item.stableId === movedStableId,
      ),
    ).toHaveLength(0);
    // The action is named postponement; stored progress keeps its own meaning.
    expect(moved?.workflowStatus).not.toBe("postponed");
  });

  it("moves focus to the moved item's visible control in the Next lane", async () => {
    const saveDraft = echoSaveDraft();
    render(
      <Wrapper saveDraft={saveDraft}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );

    const { focused } = await chooseDirectMove(
      "Current work",
      "next week",
      saveDraft,
    );

    // The Current-lane trigger left the tree; focus must not fall to the body.
    expect(focused).toBeInstanceOf(HTMLElement);
    expect(focused).not.toBe(document.body);
    expect(focused).toBeVisible();
    expect(
      (focused as HTMLElement).dataset.overviewFocus?.endsWith(
        ":a0000000-0000-4000-8000-000000000011",
      ),
    ).toBe(true);
    expect(document.activeElement).toBe(focused);
  });

  it("moves a Next item to this week in one action through the ordinary autosave", async () => {
    const saveDraft = echoSaveDraft();
    render(
      <Wrapper saveDraft={saveDraft}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );

    const { saved } = await chooseDirectMove(
      "Next work",
      "this week",
      saveDraft,
    );
    const movedStableId = "a0000000-0000-4000-8000-000000000013";
    expect(saved.find((item) => item.text === "Next work")).toMatchObject({
      id: "a0000000-0000-4000-8000-000000000012",
      stableId: movedStableId,
      type: "current",
      text: "Next work",
    });
    // Placement changes, the occurrence does not: the same record is no longer
    // Next and no second occurrence is synthesized for the lineage.
    expect(
      saved.filter((item) => item.stableId === movedStableId),
    ).toHaveLength(1);
  });

  // A move is an ordinary draft change: when another tab saved the section
  // first, the autosave is refused and the Overview must show the saved
  // placement again instead of keeping the move this tab never persisted.
  it("reloads the saved placement when a move autosave hits a stale-tab conflict", async () => {
    const conflict = new TRPCClientError("stale version");
    Object.defineProperty(conflict, "data", {
      value: { httpStatus: 409, code: "CONFLICT" },
      configurable: true,
    });
    // The other tab changed the content too: a version-only bump would look
    // unchanged to the draft and keep the local move.
    const saveDraft = vi.fn(
      (_input: unknown, current: ReportSectionReadModel) => {
        Object.defineProperty(conflict, "serverSection", {
          configurable: true,
          value: {
            ...current,
            version: current.version + 1,
            items: current.items.map((item) =>
              item.text === "Current work"
                ? { ...item, text: "Saved in the other tab" }
                : item,
            ),
          },
        });
        return Promise.reject(conflict);
      },
    );
    render(
      <Wrapper saveDraft={saveDraft}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );

    const moveItem = await openMoveMenu("Current work", "next week");
    vi.useFakeTimers();
    try {
      fireEvent.click(moveItem);
      await act(() => vi.advanceTimersByTimeAsync(0));
      await act(() => vi.advanceTimersByTimeAsync(5000));
      await act(() => vi.advanceTimersByTimeAsync(0));
    } finally {
      vi.useRealTimers();
    }
    expect(saveDraft).toHaveBeenCalledOnce();

    await pollUntil(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "This section was changed elsewhere. Reloaded the latest version — re-apply your changes and save again.",
      ),
    );
    // The lanes render twice (mobile and desktop copies); the server text
    // must sit in a Current lane and nowhere in Next.
    const laneSelector = {
      current: '[data-overview-lineage-lane="current"]',
      next: '[data-overview-lineage-lane="next"]',
    } as const;
    const lanesHolding = (source: keyof typeof laneSelector) =>
      Array.from(
        document.querySelectorAll<HTMLElement>(laneSelector[source]),
      ).filter(
        (lane) => within(lane).queryByText("Saved in the other tab") !== null,
      );
    await pollUntil(() => {
      expect(lanesHolding("current").length).toBeGreaterThan(0);
      expect(lanesHolding("next")).toHaveLength(0);
    });
  });

  // A genuine Next item moves directly, so the editor Move only remains on
  // the legacy derived plan — the promotion path still exercised below.
  it("returns focus to a visible same-item control after cancelling a Move", async () => {
    const user = userEvent.setup();
    const saveDraft = vi.fn();
    render(
      <Wrapper legacyNextText="Legacy next-week plan" saveDraft={saveDraft}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );

    const preview = await itemPreview("Legacy next-week plan");
    const opener = within(preview).getByRole("button", { name: /^Edit text:/ });
    await user.click(opener);
    expect(screen.getByRole("button", { name: /^Move/ })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(saveDraft).not.toHaveBeenCalled();
    await pollUntil(() => expect(opener).toHaveFocus());
  });

  it("returns focus to More details when dismissing the unchanged Sheet", async () => {
    const user = userEvent.setup();
    const saveDraft = vi.fn();
    const resolvePlan = vi.fn(() => Promise.resolve({}));
    render(
      <Wrapper saveDraft={saveDraft} resolvePlan={resolvePlan}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );

    await openItemEditor(user, "Next work");
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(saveDraft).not.toHaveBeenCalled();
    expect(resolvePlan).not.toHaveBeenCalled();
    const moreDetails = await screen.findByRole("button", {
      name: "More details",
    });
    await pollUntil(() => expect(moreDetails).toHaveFocus());
  });

  it("confirms carried work through the canonical editor save without field changes", async () => {
    const user = userEvent.setup();
    const saveDraft = vi.fn(
      (input: unknown, current: ReportSectionReadModel) => {
        const draft = input as {
          readonly version: number;
          readonly items: ReportSectionReadModel["items"];
        };
        return Promise.resolve({
          ...current,
          version: draft.version + 1,
          items: draft.items,
        });
      },
    );
    render(
      <Wrapper currentCarriedOver saveDraft={saveDraft}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );

    const status = await screen.findByRole("button", {
      name: "Status not set",
    });
    // The submit-readiness deep link still resolves to the status icon.
    expect(status).toHaveAttribute(
      "data-overview-focus",
      "confirm:current:a0000000-0000-4000-8000-000000000011",
    );
    await openItemEditor(user, "Current work");
    const editor = screen.getByRole("form", {
      name: "This week update for Payments",
    });
    expect(
      within(editor).getByRole("textbox", { name: /Description/ }),
    ).toHaveValue("Current work");

    // Saving with no field change still clears the carriedOver marker via the
    // existing confirmation patch on the normal draft save path.
    await user.click(within(editor).getByRole("button", { name: "Save" }));
    await pollUntil(() => expect(saveDraft).toHaveBeenCalledOnce());
    const saved = (
      saveDraft.mock.calls[0]?.[0] as {
        readonly items: ReportSectionReadModel["items"];
      }
    ).items.find((item) => item.text === "Current work");
    expect(saved).toMatchObject({ carriedOver: false });
    await pollUntil(() =>
      expect(
        screen.queryByRole("button", {
          name: "Status not set",
        }),
      ).toBeNull(),
    );
    // Focus returns to the row action that opened Record.
    expect(
      await screen.findByRole("button", {
        name: "Edit details: Current work",
      }),
    ).toHaveFocus();
  });
});
