import { QueryClient } from "@tanstack/react-query";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TRPCClientError } from "@trpc/client";
import type { LeadOpenWorkHistoryOccurrence, ReportSectionReadModel } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import {
  itemPreview,
  openItemEditor,
  pollUntil,
  PROJECT_ID,
  removeUnavailableTesting,
  REPORT_ID,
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

describe("LeadForm Overview", () => {
  it("reaches the terminal outcome composer through the status menu for a committed Current item", async () => {
    const user = userEvent.setup();
    const resolvePlan = vi.fn();
    render(
      <Wrapper legacyNextText="Continue next week" resolvePlan={resolvePlan}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );

    await openItemEditor(user, "Current work");
    const editor = await screen.findByRole("form", {
      name: "This week update for Payments",
    });
    await user.click(within(editor).getByRole("button", { name: "Done" }));
    await user.click(within(editor).getByRole("button", { name: "Save" }));
    expect(await within(editor).findByRole("alert")).toHaveTextContent(
      "A completed item cannot have a next step",
    );
    expect(within(editor).getByRole("textbox", { name: /Next step/ })).toHaveValue(
      "Continue next week",
    );
    expect(screen.queryByText(/Cancel, then choose/)).toBeNull();
    await user.click(within(editor).getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: "Discard" }));

    const settled = await itemPreview("Current work");
    await user.click(
      await within(settled).findByRole("button", {
        name: /^All statuses: Current work/,
      }),
    );
    await user.click(
      await screen.findByRole("menuitem", {
        name: "Won’t do…",
      }),
    );
    const composer = await screen.findByRole("form", { name: "Resolve plan" });
    await user.click(within(composer).getByRole("button", { name: "Won't do" }));
    const reason = within(composer).getByRole("textbox", { name: "Why won't this be done?" });
    await user.type(reason, "The dependency was retired");
    expect(reason).toHaveFocus();
    expect(reason).toHaveValue("The dependency was retired");
    await user.click(within(composer).getByRole("button", { name: "Save outcome" }));
    await pollUntil(() => {
      expect(resolvePlan).toHaveBeenCalledOnce();
    });
    expect(resolvePlan.mock.calls[0]?.[0]).toMatchObject({
      outcome: "wont_do",
      reason: "The dependency was retired",
    });
  });

  it("retains a failed outcome and retries the same command without losing its reason", async () => {
    const user = userEvent.setup();
    const sourceReportId = "a0000000-0000-4000-8000-000000000020";
    const sourceRecordId = "a0000000-0000-4000-8000-000000000021";
    const openWork: LeadOpenWorkHistoryOccurrence = {
      source: "published",
      reportId: sourceReportId,
      reportSectionId: "a0000000-0000-4000-8000-000000000023",
      periodStart: new Date("2026-07-06T00:00:00.000Z"),
      periodEnd: new Date("2026-07-12T00:00:00Z"),
      parent: { kind: "product", id: PROJECT_ID, name: "Payments" },
      item: {
        id: sourceRecordId,
        stableId: "a0000000-0000-4000-8000-000000000022",
        projectId: PROJECT_ID,
        activityId: null,
        type: "next",
        text: "Deferred provider rollout",
        tag: "delivery",
        workflowStatus: "postponed",
        carriedOver: false,
        pausedReason: null,
        stageNames: ["Testing"],
      },
    };
    const resolvePlan = vi
      .fn<(input: unknown, section: ReportSectionReadModel) => Promise<unknown>>()
      .mockRejectedValue(new Error("Network unavailable"));
    render(
      <Wrapper openWork={[openWork]} resolvePlan={resolvePlan}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );
    await user.click(await screen.findByRole("button", { name: /^Last week/ }));
    await user.click(await screen.findByRole("button", { name: /^Replan deferred work: /u }));
    const form = screen.getByRole("form", { name: "Resolve plan" });
    await user.click(within(form).getByRole("button", { name: "Won't do" }));
    await removeUnavailableTesting(user);
    const reason = within(form).getByRole("textbox", { name: "Why won't this be done?" });
    await user.type(reason, "The dependency was retired");
    expect(reason).toHaveFocus();
    expect(reason).toHaveValue("The dependency was retired");
    await user.click(within(form).getByRole("button", { name: "Save outcome" }));
    expect(await within(form).findByRole("alert")).toHaveTextContent("Could not save. Try again.");
    expect(reason).toHaveValue("The dependency was retired");
    await user.click(within(form).getByRole("button", { name: "Save outcome" }));
    await pollUntil(() => {
      expect(resolvePlan).toHaveBeenCalledTimes(2);
    });
    expect(resolvePlan.mock.calls[1]?.[0]).toEqual(resolvePlan.mock.calls[0]?.[0]);
    expect(resolvePlan.mock.calls[0]?.[0]).toMatchObject({
      stageNames: ["Development"],
      outcome: "wont_do",
      reason: "The dependency was retired",
    });
  });

  it("keeps the open composer mounted when an overview refresh fails", async () => {
    const user = userEvent.setup();
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const failOverview = vi.fn(() => false);
    render(
      <Wrapper client={client} failOverview={failOverview}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );
    await openItemEditor(user, "Current work");
    const text = screen.getByRole("textbox", { name: /Description/ });
    await user.clear(text);
    await user.type(text, "Keep my work during a network error");
    failOverview.mockReturnValue(true);
    await act(async () => {
      await client.refetchQueries({
        queryKey: [["leadForm", "statusOverview"]],
      });
    });
    expect(
      await screen.findByText("Overview could not refresh. Showing the last loaded overview."),
    ).toBeVisible();
    expect(screen.getByRole("textbox", { name: /Description/ })).toBe(text);
    expect(text).toHaveValue("Keep my work during a network error");
    failOverview.mockReturnValue(false);
    // A background refresh can complete while the modal protects pending input.
    await act(async () => {
      await client.refetchQueries({
        queryKey: [["leadForm", "statusOverview"]],
      });
    });
    expect(text).toHaveValue("Keep my work during a network error");
  });

  it.each(["replacement", "removal", "conflict", "read-only"] as const)(
    "preserves unsaved input without writing over a %s",
    async (change) => {
      const user = userEvent.setup();
      const client = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      render(
        <Wrapper client={client}>
          <LeadForm reportId={REPORT_ID} mode="overview" />
        </Wrapper>,
      );
      await openItemEditor(user, "Current work");
      const text = screen.getByRole("textbox", { name: /Description/ });
      await user.clear(text);
      await user.type(text, "My unsaved result");
      const queryKey = [["leadForm", "byPeriod"], { reportId: REPORT_ID }];
      const loaded = client.getQueryData<{ section: ReportSectionReadModel }>(queryKey);
      if (!loaded) throw new Error("Expected a loaded section");
      const replacement = {
        ...loaded,
        readOnly: change === "read-only",
        section: {
          ...loaded.section,
          version: loaded.section.version + 1,
          reportSectionId:
            change === "replacement"
              ? "a0000000-0000-4000-8000-000000000099"
              : loaded.section.reportSectionId,
          items:
            change === "removal"
              ? []
              : loaded.section.items.map((item) => ({
                  ...item,
                  text: change === "conflict" ? "Another saved update" : item.text,
                })),
        },
      };
      act(() => {
        client.setQueryData(queryKey, replacement);
      });
      const recovery = within(
        await screen.findByRole("region", { name: "Unsaved update recovery" }),
      );
      expect(recovery.getByRole("textbox", { name: /Description/ })).toHaveValue(
        "My unsaved result",
      );
      expect(recovery.getByRole("textbox", { name: /Next step/ })).toBeVisible();
      expect(recovery.getByRole("button", { name: "Save" })).toBeDisabled();
      fireEvent.keyDown(recovery.getByRole("textbox", { name: /Description/ }), {
        key: "Enter",
        ctrlKey: true,
      });
      expect(client.getQueryData(queryKey)).toEqual(replacement);
      expect(recovery.getByRole("textbox", { name: /Description/ })).toHaveValue(
        "My unsaved result",
      );
      await user.click(recovery.getByRole("button", { name: "Cancel" }));
      expect(
        screen.queryByRole("region", { name: "Unsaved update recovery" }),
      ).not.toBeInTheDocument();
    },
  );

  it("retains the submitted inline value when the save coordinator refetches after a conflict", async () => {
    const user = userEvent.setup();
    const conflict = new TRPCClientError("stale version");
    Object.defineProperty(conflict, "data", {
      value: { httpStatus: 409, code: "CONFLICT" },
      configurable: true,
    });
    // Mock mirrors the real call signature; the unused parameter keeps the rest in position.
    const saveDraft = vi.fn((_input: unknown, current: ReportSectionReadModel) => {
      Object.defineProperty(conflict, "serverSection", {
        configurable: true,
        value: {
          ...current,
          version: current.version + 1,
          items: current.items.map((item) =>
            item.text === "Current work" ? { ...item, text: "Saved in the other tab" } : item,
          ),
        },
      });
      return Promise.reject(conflict);
    });
    render(
      <Wrapper saveDraft={saveDraft}>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );
    await openItemEditor(user, "Current work");
    const description = screen.getByRole("textbox", { name: /Description/ });
    await user.clear(description);
    await user.type(description, "Keep my submitted update");
    await user.click(screen.getByRole("button", { name: "Save" }));

    const recovery = within(await screen.findByRole("region", { name: "Unsaved update recovery" }));
    expect(saveDraft).toHaveBeenCalledOnce();
    expect(recovery.getByRole("textbox", { name: /Description/ })).toHaveValue(
      "Keep my submitted update",
    );
    expect(recovery.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(screen.getByText("Saved in the other tab")).toBeInTheDocument();
    expect(screen.getByTestId("overview-save-state")).not.toHaveTextContent("All changes saved");
  });

  it.each([false, true])(
    "retries a failed inline save and keeps a later edit=%s",
    async (editAfterFailure) => {
      const user = userEvent.setup();
      let attempt = 0;
      const saveDraft = vi.fn((input: unknown, current: ReportSectionReadModel) => {
        attempt += 1;
        if (attempt === 1) return Promise.reject(new Error("network unavailable"));
        const draft = input as {
          readonly version: number;
          readonly items: ReportSectionReadModel["items"];
        };
        return Promise.resolve({
          ...current,
          version: draft.version + 1,
          items: draft.items,
        });
      });
      render(
        <Wrapper saveDraft={saveDraft}>
          <LeadForm reportId={REPORT_ID} mode="overview" />
        </Wrapper>,
      );
      await openItemEditor(user, "Current work");
      const description = screen.getByRole("textbox", { name: /Description/ });
      await user.clear(description);
      await user.type(description, "Retained retry value");
      await user.click(screen.getByRole("button", { name: "Save" }));
      expect(
        await screen.findByText("Save failed. Your update is still here; try saving again."),
      ).toBeInTheDocument();
      if (editAfterFailure) {
        const retainedDescription = screen.getByRole("textbox", {
          name: /Description/,
        });
        await user.type(retainedDescription, " plus correction");
        expect(retainedDescription).toHaveValue("Retained retry value plus correction");
      }
      await user.click(screen.getByRole("button", { name: "Save" }));

      // The retry re-sends the identical request; later typing is never mixed
      // into it and stays in the editor for its own Save.
      await pollUntil(() => {
        expect(saveDraft).toHaveBeenCalledTimes(2);
      });
      expect(
        (
          saveDraft.mock.calls[1]?.[0] as {
            items: readonly { text: string }[];
          }
        ).items.map((item) => item.text),
      ).toContain("Retained retry value");
      if (editAfterFailure) {
        const kept = await screen.findByRole("textbox", {
          name: /Description/,
        });
        expect(kept).toHaveValue("Retained retry value plus correction");
        await user.click(screen.getByRole("button", { name: "Save" }));
        await pollUntil(() => {
          expect(saveDraft).toHaveBeenCalledTimes(3);
        });
        expect(
          (
            saveDraft.mock.calls[2]?.[0] as {
              items: readonly { text: string }[];
            }
          ).items.map((item) => item.text),
        ).toContain("Retained retry value plus correction");
      }
      expect(
        await screen.findByRole("button", {
          name: `${
            editAfterFailure ? "Retained retry value plus correction" : "Retained retry value"
          }: Edit text, This week`,
        }),
      ).toBeInTheDocument();
    },
  );
  it("uses the overview query and exposes the shared authoring chrome", async () => {
    render(
      <Wrapper>
        <LeadForm reportId={REPORT_ID} mode="overview" />
      </Wrapper>,
    );

    // The overview renders while its editor is still loading and mounts again once it is ready.
    const documentActions = await screen.findByRole("group", {
      name: "Document actions",
    });
    expect(within(screen.getByTestId("status-overview")).getByText("Payments")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /^Edit$/ })).toBeNull();
    const slideLinks = screen.getAllByRole("link", { name: "Slides" });
    expect(slideLinks.length).toBeGreaterThan(0);
    for (const link of slideLinks) {
      expect(link).toHaveAttribute("href", `/reporter/report/${REPORT_ID}?mode=slides`);
    }
    expect(screen.queryByRole("link", { name: "Risks & decisions" })).toBeNull();
    expect(screen.queryByTestId("lead-report-form")).toBeNull();
    expect(documentActions).toBeVisible();
    expect(screen.getByRole("button", { name: "Next → Review" })).toBeVisible();
    expect(screen.queryByTestId("report-toolbar")).toBeNull();
  });
});
