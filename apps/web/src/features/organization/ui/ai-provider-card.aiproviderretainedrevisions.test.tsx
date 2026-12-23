import { fireEvent, render, screen, within } from "@testing-library/react";
import { aiProviderConfigurationReadSchema } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { AiProviderCardContent } from "./ai-provider-card";
import { control, revision } from "./ai-provider-card.fixtures";
import { AiProviderRetainedRevisions } from "./ai-provider-form-actions/ai-provider-retained-revisions";
import { AiProviderRevisionDetails } from "./ai-provider-form-actions/ai-provider-revision-details";

const mutations = () => {
  const mutation = () => ({
    isPending: false,
    isError: false,
    mutate: vi.fn(),
  });
  return {
    save: mutation(),
    test: mutation(),
    activate: mutation(),
    disable: mutation(),
    restore: mutation(),
    discard: mutation(),
  };
};

describe("AiProviderRetainedRevisions", () => {
  it("confirms discard and exposes pending state for disposable attempts", () => {
    const active = revision("active");
    const failed = revision("failed");
    const onDiscard = vi.fn();

    const view = render(
      <AiProviderRetainedRevisions
        revisions={[active, failed]}
        activeRevisionId={active.id}
        busy={false}
        restorePendingRevisionId={null}
        discardPendingRevisionId={null}
        onRestore={vi.fn()}
        onDiscard={onDiscard}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: /^Discard$/,
      }),
    );
    expect(onDiscard).toHaveBeenCalledWith(failed.id);

    view.rerender(
      <AiProviderRetainedRevisions
        revisions={[active, failed]}
        activeRevisionId={active.id}
        busy
        restorePendingRevisionId={null}
        discardPendingRevisionId={failed.id}
        onRestore={vi.fn()}
        onDiscard={onDiscard}
      />,
    );
    const discarding = screen.getByRole("button", { name: "Discarding…" });
    expect(discarding).toHaveAttribute("aria-disabled", "true");
    expect(discarding).toHaveAttribute("aria-busy", "true");
  });

  it("keeps restore for retained revisions and hides discard", () => {
    const active = revision("active");
    const superseded = revision("superseded");
    const onRestore = vi.fn();
    render(
      <AiProviderRetainedRevisions
        revisions={[active, superseded]}
        activeRevisionId={active.id}
        busy={false}
        restorePendingRevisionId={null}
        discardPendingRevisionId={null}
        onRestore={onRestore}
        onDiscard={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Restore" }));
    const dialog = screen.getByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Restore" }));
    expect(onRestore).toHaveBeenCalledWith(superseded.id);
    expect(screen.queryByRole("button", { name: "Discard" })).not.toBeInTheDocument();
  });

  it("limits pending feedback to the revision being changed", () => {
    const active = revision("active");
    const failed = revision("failed");
    const other = { ...revision("failed"), id: "other-revision" };
    render(
      <AiProviderRetainedRevisions
        revisions={[active, failed, other]}
        activeRevisionId={active.id}
        busy
        restorePendingRevisionId={null}
        discardPendingRevisionId={failed.id}
        onRestore={vi.fn()}
        onDiscard={vi.fn()}
      />,
    );

    const discarding = screen.getByRole("button", { name: "Discarding…" });
    expect(discarding).toHaveAttribute("aria-disabled", "true");
    expect(discarding).toHaveAttribute("aria-busy", "true");
    expect(screen.getAllByRole("button", { name: "Discard" })).toHaveLength(1);
  });
});

describe("provider persisted test and measurement state", () => {
  it.each(["queued", "running"] as const)(
    "locks activation while the latest test is %s",
    (state) => {
      const tested = aiProviderConfigurationReadSchema.parse({
        ...revision("validated", "22222222-2222-4222-8222-222222222222"),
        latestExecution: {
          id: "33333333-3333-4333-8333-333333333333",
          testSuiteVersion: "v1",
          state,
          outcome: null,
          failureCode: null,
          checks: [],
          requestedAt: new Date(),
          startedAt: state === "running" ? new Date() : null,
          completedAt: null,
        },
      });
      render(
        <AiProviderCardContent
          data={{ ...control(null), revisions: [tested] }}
          savedRevision={tested}
          message={null}
          mutations={mutations() as never}
          onSave={vi.fn()}
        />,
      );
      expect(screen.getByRole("button", { name: "Activate" })).toBeDisabled();
      expect(
        screen.getByRole("button", {
          name: state === "queued" ? "Queued…" : "Testing…",
        }),
      ).toBeDisabled();
      expect(
        screen.getByText("Wait for the capability test to finish before activating."),
      ).toBeVisible();
      const workflow = screen.getByRole("list", {
        name: "AI provider setup workflow",
      });
      expect(within(workflow).getByText("Activate").closest("li")).toHaveAttribute(
        "aria-current",
        "step",
      );
      expect(within(workflow).queryByText("Available")).toBeNull();
      expect(within(workflow).getByText("Waiting for capability test")).toBeVisible();
    },
  );

  it.each(["draft", "failed"] as const)(
    "shows unmeasured dimensions for a %s revision",
    (lifecycle) => {
      const unmeasured = aiProviderConfigurationReadSchema.parse({
        ...revision(lifecycle, "22222222-2222-4222-8222-222222222222"),
        embeddings: {
          mode: "reuse_generation",
          model: "embed",
          dimensions: null,
        },
      });
      render(
        <>
          <AiProviderRevisionDetails revision={unmeasured} />
          <AiProviderRetainedRevisions
            revisions={[unmeasured]}
            activeRevisionId={null}
            busy={false}
            restorePendingRevisionId={null}
            discardPendingRevisionId={null}
            onRestore={vi.fn()}
            onDiscard={vi.fn()}
          />
        </>,
      );
      expect(screen.getByTestId("integration-ai-rag")).toHaveTextContent("embed / not measured");
      expect(screen.getByText(/· (draft|failed) · embed \/ not measured/)).toBeVisible();
    },
  );
});
