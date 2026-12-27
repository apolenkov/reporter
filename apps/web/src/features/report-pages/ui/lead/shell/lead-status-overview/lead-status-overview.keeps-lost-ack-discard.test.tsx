import { QueryClient } from "@tanstack/react-query";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TRPCClientError } from "@trpc/client";
import type { LeadOpenWorkHistoryOccurrence, ReportSectionReadModel } from "@weeklyreport/shared";
import { toast } from "sonner";
import { expect, it, vi } from "vitest";

import { LeadForm } from "../lead-form-unfinished-save/lead-form";
import { choose } from "../tests/guided-carry.fixtures";
import {
  itemPreview,
  openItemEditor,
  pollUntil,
  PREDECESSOR_REPORT_ID,
  PROJECT_ID,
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

it("keeps lost-ACK discard recovery after a real CAS conflict and never compensates at the refetched version", async () => {
  const user = userEvent.setup();
  const versions: number[] = [];
  let server: ReportSectionReadModel | undefined;
  const saveDraft = vi.fn((input: unknown, current: ReportSectionReadModel) => {
    server ??= current;
    const draft = input as {
      version: number;
      items: ReportSectionReadModel["items"];
    };
    versions.push(draft.version);
    if (saveDraft.mock.calls.length === 1) {
      server = { ...server, version: server.version + 1, items: draft.items };
      return Promise.reject(
        Object.assign(new Error("ACK lost after commit"), {
          serverSection: server,
        }),
      );
    }
    if (draft.version !== server.version) {
      const conflict = new TRPCClientError("Version conflict");
      Object.defineProperty(conflict, "data", {
        value: { code: "CONFLICT", httpStatus: 409 },
        configurable: true,
      });
      return Promise.reject(conflict);
    }
    return Promise.reject(new Error("Unexpected automatic compensation"));
  });
  render(
    <Wrapper saveDraft={saveDraft}>
      <LeadForm reportId={REPORT_ID} mode="overview" />
    </Wrapper>,
  );
  await openItemEditor(user, "Current work");
  const description = screen.getByRole("textbox", { name: /Description/ });
  await user.clear(description);
  await user.type(description, "Committed but unacknowledged");
  await user.click(screen.getByRole("button", { name: "Save" }));
  await screen.findByText("Save failed. Your update is still here; try saving again.");
  await user.keyboard("{Escape}");
  await user.click(screen.getByRole("button", { name: "Discard" }));
  const recovery = await screen.findByRole("region", {
    name: "Unsaved update recovery",
  });
  expect(within(recovery).getByRole("textbox", { name: /Description/ })).toHaveValue(
    "Committed but unacknowledged",
  );
  expect(screen.getByRole("button", { name: "What to fix", hidden: true })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  expect(server?.items.find((item) => item.type === "current")?.text).toBe(
    "Committed but unacknowledged",
  );
  expect(versions).toEqual([1, 1]);
  expect(saveDraft).toHaveBeenCalledTimes(2);
});

it.each(["success", "error"] as const)(
  "allows a valid B plan while A is pending and isolates A's late %s",
  async (late) => {
    const user = userEvent.setup();
    const reportB = "a0000000-0000-4000-8000-000000000060";
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const work: LeadOpenWorkHistoryOccurrence = {
      source: "published",
      reportId: PREDECESSOR_REPORT_ID,
      reportSectionId: "a0000000-0000-4000-8000-000000000062",
      periodStart: new Date("2026-07-06"),
      periodEnd: new Date("2026-07-12"),
      parent: { kind: "product", id: PROJECT_ID, name: "Payments" },
      item: {
        id: "a0000000-0000-4000-8000-000000000063",
        stableId: "a0000000-0000-4000-8000-000000000064",
        projectId: PROJECT_ID,
        activityId: null,
        type: "next",
        text: "Report scoped deferred work",
        tag: "delivery",
        workflowStatus: "postponed",
        carriedOver: false,
        pausedReason: null,
        stageNames: ["Development"],
      },
    };

    const flightA = Promise.withResolvers<unknown>();
    const flightB = Promise.withResolvers<unknown>();
    const resolvePlan = vi.fn((input: unknown, section: ReportSectionReadModel) => {
      const command = input as {
        reportSectionId: string;
        version: number;
        planText: string;
      };
      expect(command.reportSectionId).toBe(section.reportSectionId);
      expect(command.version).toBe(section.version);
      return section.reportId === REPORT_ID ? flightA.promise : flightB.promise;
    });
    function RenderReport({ reportId }: { readonly reportId: string }) {
      return (
        <Wrapper
          reportId={reportId}
          client={client}
          openWork={[work]}
          resolvePlan={resolvePlan}
          inputProvider
        >
          <LeadForm reportId={reportId} mode="overview" />
        </Wrapper>
      );
    }
    const rendered = render(<RenderReport reportId={REPORT_ID} />);
    await user.click(await screen.findByRole("button", { name: /^Last week/ }));
    await choose(
      user,
      await screen.findByRole("button", { name: /^Destination: /u }),
      "Drop or change it…",
    );
    await user.click(screen.getByRole("button", { name: "Save outcome" }));
    await pollUntil(() => {
      expect(resolvePlan).toHaveBeenCalledOnce();
    });
    rendered.rerender(<RenderReport reportId={reportB} />);
    await user.click(await screen.findByRole("button", { name: /^Last week/ }));
    const replanB = await screen.findByRole("button", {
      name: /^Destination: /u,
    });
    await vi.waitFor(
      () => {
        expect(replanB).toBeEnabled();
      },
      { timeout: 1000 },
    );
    await choose(user, replanB, "Drop or change it…");
    const inputB = screen.getByRole("textbox", {
      name: "Next-period commitment",
    });
    await user.clear(inputB);
    await user.type(inputB, "Only B's authored commitment");
    await user.click(screen.getByRole("button", { name: "Save outcome" }));
    await pollUntil(() => {
      expect(resolvePlan).toHaveBeenCalledTimes(2);
    });
    const sectionA = resolvePlan.mock.calls.at(0)?.[1];
    const sectionB = resolvePlan.mock.calls.at(1)?.[1];
    if (!sectionA || !sectionB) throw new Error("Both scoped commands must have been sent");
    expect(sectionB.reportId).toBe(reportB);
    expect(sectionB.reportSectionId).not.toBe(sectionA.reportSectionId);
    vi.mocked(toast.success).mockClear();
    await act(async () => {
      if (late === "error") flightA.reject(new Error("Late A failure"));
      else
        flightA.resolve({
          section: {
            ...sectionA,
            version: 2,
            items: [
              ...sectionA.items,
              {
                ...work.item,
                id: "a0000000-0000-4000-8000-000000000066",
                workflowStatus: "planned",
              },
            ],
          },
          stableId: work.item.stableId,
          replayed: false,
        });
      await flightA.promise.catch(() => undefined);
    });
    expect(inputB).toHaveValue("Only B's authored commitment");
    expect(screen.getByRole("form", { name: "Resolve plan" })).toBeInTheDocument();
    const saving = screen.getByRole("button", { name: /Saving/ });
    expect(saving).toHaveAttribute("aria-disabled", "true");
    expect(saving).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByText("Late A failure")).not.toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
    await act(async () => {
      flightB.resolve({
        section: {
          ...sectionB,
          version: 2,
          items: [
            ...sectionB.items,
            {
              ...work.item,
              id: "a0000000-0000-4000-8000-000000000065",
              text: "Only B's authored commitment",
              workflowStatus: "planned",
            },
          ],
        },
        stableId: work.item.stableId,
        replayed: false,
      });
      await flightB.promise;
    });
    await pollUntil(() => {
      expect(screen.queryByRole("form", { name: "Resolve plan" })).not.toBeInTheDocument();
    });
    expect(toast.success).toHaveBeenCalledOnce();
    expect(toast.success).toHaveBeenCalledWith("Plan outcome saved");
    await user.click(screen.getByRole("button", { name: "This and next" }));
    await itemPreview("Only B's authored commitment");
    expect(
      screen.getByRole("textbox", {
        name: "Add what happened — Payments, This week",
      }),
    ).toBeEnabled();
    rendered.unmount();
    client.clear();
  },
);
