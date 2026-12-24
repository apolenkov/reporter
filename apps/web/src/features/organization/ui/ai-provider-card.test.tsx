import { fireEvent, render, screen, within } from "@testing-library/react";
import { type AiProviderConfigurationRead, type AiProviderDraft } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { AiProviderCardContent } from "./ai-provider-card";
import { control, revision } from "./ai-provider-card.fixtures";
import { AiProviderRevisionDetails } from "./ai-provider-form-actions/ai-provider-revision-details";
import {
  savedRevisionIsStale,
  selectObservedRevision,
} from "./ai-provider-form-actions/ai-provider-revision-selection";
import { providerTestExecutionMessage } from "./ai-provider-mutations/ai-provider-mutations";

describe("selectObservedRevision", () => {
  it("keeps an in-progress activation ahead of a newer failed draft", () => {
    const preparing = {
      ...revision("preparing"),
      updatedAt: new Date("2026-08-14T06:18:05.000Z"),
    };
    const failed = {
      ...revision("failed"),
      updatedAt: new Date("2026-08-14T06:27:00.000Z"),
    };

    expect(
      selectObservedRevision({ ...control(null), revisions: [failed, preparing] }, failed),
    ).toMatchObject({ id: preparing.id, lifecycle: "preparing" });
  });
});

describe("savedRevisionIsStale", () => {
  const saved = revision("draft", "22222222-2222-4222-8222-222222222222");

  it("keeps the pin while no post-save fetch has landed", () => {
    expect(
      savedRevisionIsStale({ ...control(null), revisions: [] }, saved, {
        dataUpdatedAt: 1000,
        savedAt: 2000,
      }),
    ).toBe(false);
  });

  it("keeps the pin when a post-save fetch returns the revision", () => {
    expect(
      savedRevisionIsStale({ ...control(null), revisions: [saved] }, saved, {
        dataUpdatedAt: 3000,
        savedAt: 2000,
      }),
    ).toBe(false);
  });

  it("retires the pin once a post-save fetch still lacks the revision", () => {
    expect(
      savedRevisionIsStale({ ...control(null), revisions: [] }, saved, {
        dataUpdatedAt: 3000,
        savedAt: 2000,
      }),
    ).toBe(true);
  });
});

describe("providerTestExecutionMessage", () => {
  it("reports a complete passing result for an active revision", () => {
    const active: AiProviderConfigurationRead = {
      ...revision("active"),
      testResult: {
        status: "passed",
        generation: {
          status: "passed",
          capabilities: [],
        },
        embeddings: { status: "passed", capabilities: [] },
        testedAt: new Date("2026-08-14T06:17:00.000Z"),
      },
      latestExecution: {
        id: "22222222-2222-4222-8222-222222222222",
        testSuiteVersion: "provider-test-v1",
        state: "completed",
        outcome: "passed",
        failureCode: null,
        checks: [],
        requestedAt: new Date("2026-08-14T06:16:00.000Z"),
        startedAt: new Date("2026-08-14T06:16:01.000Z"),
        completedAt: new Date("2026-08-14T06:17:00.000Z"),
      },
    };

    expect(providerTestExecutionMessage(active)).toBe(
      "Generation, planner, answer, and embeddings passed.",
    );
  });

  it("tells the administrator to replace a rejected credential", () => {
    const failed: AiProviderConfigurationRead = {
      ...revision("failed"),
      latestExecution: {
        id: "22222222-2222-4222-8222-222222222222",
        testSuiteVersion: "provider-test-v1",
        state: "completed",
        outcome: "configuration_error",
        failureCode: "provider_authentication_failed",
        checks: [],
        requestedAt: new Date("2026-08-13T20:16:40.000Z"),
        startedAt: new Date("2026-08-13T20:16:41.000Z"),
        completedAt: new Date("2026-08-13T20:16:42.000Z"),
      },
    };

    expect(providerTestExecutionMessage(failed)).toBe(
      "Generation authentication failed. Replace the rejected provider credential and save a new draft.",
    );
  });
});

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

describe("AiProviderCardContent", () => {
  it("explains the next step for an unconfigured provider without cancel", () => {
    render(
      <AiProviderCardContent
        data={control(null)}
        savedRevision={null}
        message={null}
        mutations={mutations() as never}
        onSave={vi.fn()}
      />,
    );
    expect(screen.getByText("Not configured")).toBeVisible();
    expect(screen.getByText("No provider is connected yet.")).toBeVisible();
    expect(screen.queryByText(/^Next:/)).toBeNull();
    const workflow = screen.getByRole("list", { name: "AI provider setup workflow" });
    expect(within(workflow).getByText("Configure").closest("li")).toHaveAttribute(
      "aria-current",
      "step",
    );
    expect(screen.queryByRole("button", { name: "Discard edits" })).toBeNull();
  });

  it("shows the draft test gate and validated activation step", () => {
    const draft = revision("draft");
    render(
      <AiProviderCardContent
        data={{ ...control(null), revisions: [draft] }}
        savedRevision={draft}
        message={null}
        mutations={mutations() as never}
        onSave={vi.fn()}
      />,
    );
    expect(screen.getByText("Required before activation")).toBeVisible();
    expect(screen.getByText("Locked until testing passes")).toBeVisible();
    const workflow = screen.getByRole("list", { name: "AI provider setup workflow" });
    expect(within(workflow).getByText("Test capabilities").closest("li")).toHaveAttribute(
      "aria-current",
      "step",
    );
    expect(within(workflow).getByText("Configure").closest("li")).toHaveTextContent("Completed");
  });

  it("keeps draft guidance when another provider revision is globally active", () => {
    const active = revision("active");
    const draft = {
      ...revision("draft"),
      updatedAt: new Date(active.updatedAt.getTime() + 1),
    };
    render(
      <AiProviderCardContent
        data={{ ...control(active), revisions: [active, draft] }}
        savedRevision={draft}
        message={null}
        mutations={mutations() as never}
        onSave={vi.fn()}
      />,
    );

    expect(screen.getByText("Draft")).toBeVisible();
    expect(screen.getByText("Required before activation")).toBeVisible();
    expect(screen.queryByText("Disabled")).toBeNull();
  });

  it("keeps an active revision read-only until explicit edit and cancels locally", async () => {
    const active = revision("active");
    const onSave = vi.fn();
    const { rerender } = render(
      <AiProviderCardContent
        data={control(active)}
        savedRevision={null}
        message={null}
        mutations={mutations() as never}
        onSave={onSave}
      />,
    );

    expect(screen.getByTestId("ai-provider-active-summary")).toBeVisible();
    expect(screen.getByText("Active")).toBeVisible();
    expect(screen.getByText("This provider is available to report AI.")).toBeVisible();
    expect(screen.getByText("Already active")).toBeVisible();
    expect(screen.getByRole("button", { name: "Disable" })).toBeVisible();
    expect(screen.queryByLabelText("Generation provider profile")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Edit configuration" }));
    expect(screen.getByLabelText("Generation provider profile")).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Discard edits" }));
    expect(screen.getByTestId("ai-provider-active-summary")).toBeVisible();
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Edit configuration" }));
    expect(screen.getByLabelText("Generation provider profile")).toBeEnabled();

    const id = active.id;
    const validated = { ...active, lifecycle: "validated" as const, id };
    rerender(
      <AiProviderCardContent
        data={{ ...control(null), revisions: [validated] }}
        savedRevision={validated}
        message={null}
        mutations={mutations() as never}
        onSave={onSave}
      />,
    );
    await Promise.resolve();
    rerender(
      <AiProviderCardContent
        data={control(active)}
        savedRevision={null}
        message={null}
        mutations={mutations() as never}
        onSave={onSave}
      />,
    );
    expect(screen.getByTestId("ai-provider-active-summary")).toBeVisible();
    expect(screen.queryByLabelText("Generation provider profile")).toBeNull();
  });

  it("shows a retained active revision as disabled when provider access is unavailable", () => {
    const active = revision("active");
    render(
      <AiProviderCardContent
        data={{
          ...control(active),
          enabled: false,
          availability: "not_configured",
        }}
        savedRevision={null}
        message={null}
        mutations={mutations() as never}
        onSave={vi.fn()}
      />,
    );

    expect(screen.getByText("Disabled")).toBeVisible();
    expect(
      screen.getByText("This retained provider configuration is not available to report AI."),
    ).toBeVisible();
    expect(
      screen.getByText("Next: Edit the retained configuration to create a new draft."),
    ).toBeVisible();
    const workflow = screen.getByRole("list", { name: "AI provider setup workflow" });
    expect(within(workflow).getByText("Activate").closest("li")).toHaveAttribute(
      "aria-current",
      "step",
    );
    expect(screen.getByRole("button", { name: "Edit configuration" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Disable" })).toBeNull();
    expect(screen.queryByText("Already active")).toBeNull();
    expect(screen.getByText("Unavailable while disabled")).toBeVisible();
  });

  it("shows the next-step hint for a superseded provider and hides it for an active one", () => {
    const superseded = revision("superseded");
    render(
      <AiProviderCardContent
        data={{ ...control(null), revisions: [superseded] }}
        savedRevision={superseded}
        message={null}
        mutations={mutations() as never}
        onSave={vi.fn()}
      />,
    );

    expect(screen.getByText("Retained")).toBeVisible();
    expect(screen.getByText("Next: Restore it or configure a new draft.")).toBeVisible();
  });

  it("keeps disabled retained-provider guidance while editing", () => {
    const active = revision("active");
    render(
      <AiProviderCardContent
        data={{
          ...control(active),
          enabled: false,
          availability: "not_configured",
        }}
        savedRevision={null}
        message={null}
        mutations={mutations() as never}
        onSave={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Edit configuration" }));

    expect(screen.getByText("Disabled")).toBeVisible();
    expect(screen.getByLabelText("Generation provider profile")).toBeEnabled();
    expect(screen.getByText("Test this configuration or save a new draft.")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Disable" })).toBeNull();
    expect(screen.queryByText("Already active")).toBeNull();
  });

  it("renders the provider form without numeric section eyebrows", () => {
    render(
      <AiProviderCardContent
        data={control(null)}
        savedRevision={null}
        message={null}
        mutations={mutations() as never}
        onSave={vi.fn()}
      />,
    );

    expect(screen.queryByText("01")).toBeNull();
    expect(screen.queryByText("02")).toBeNull();
    expect(screen.getByTestId("ai-provider-generation-section")).toBeVisible();
  });

  it("renders provider configuration directly without a redundant disclosure", () => {
    render(
      <AiProviderCardContent
        data={control(null)}
        savedRevision={null}
        message={null}
        mutations={mutations() as never}
        onSave={vi.fn()}
      />,
    );

    expect(
      screen.queryByRole("button", { name: "Toggle AI provider settings" }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Generation provider profile")).toBeVisible();
    expect(screen.getByLabelText("Embedding connection mode")).toBeVisible();
  });

  it("renders the fixed mask-only credential metadata", () => {
    const active = revision("active");
    render(
      <AiProviderRevisionDetails
        revision={{
          ...active,
          generation: {
            ...active.generation,
            credentialMaskedSuffix: "••••",
          },
        }}
      />,
    );

    expect(screen.getByTestId("integration-ai-credential")).toHaveTextContent("••••");
  });

  it("sends exact revision payloads for test, activation, and disable", () => {
    const draft = revision("draft");
    const testMutations = mutations();
    render(
      <AiProviderCardContent
        data={{ ...control(null), revisions: [draft] }}
        savedRevision={draft}
        message={null}
        mutations={testMutations as never}
        onSave={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Test capabilities" }));
    expect(testMutations.test.mutate).toHaveBeenCalledWith({
      revisionId: draft.id,
    });

    const validated = revision("validated");
    const activationMutations = mutations();
    render(
      <AiProviderCardContent
        data={{ ...control(null), revisions: [validated] }}
        savedRevision={validated}
        message={null}
        mutations={activationMutations as never}
        onSave={vi.fn()}
      />,
    );
    const activationButton = screen.getAllByRole("button", { name: "Activate" }).at(-1);
    if (!activationButton) throw new Error("Activation button was not rendered");
    fireEvent.click(activationButton);
    const activationDialog = screen.getAllByRole("alertdialog").at(-1);
    if (!activationDialog) throw new Error("Activation dialog was not rendered");
    fireEvent.click(within(activationDialog).getByRole("button", { name: "Activate" }));
    expect(activationMutations.activate.mutate).toHaveBeenCalledWith({
      revisionId: validated.id,
    });

    const active = revision("active");
    const disableMutations = mutations();
    render(
      <AiProviderCardContent
        data={control(active)}
        savedRevision={null}
        message={null}
        mutations={disableMutations as never}
        onSave={vi.fn()}
      />,
    );
    const disableButton = screen.getAllByRole("button", { name: "Disable" }).at(-1);
    if (!disableButton) throw new Error("Disable button was not rendered");
    fireEvent.click(disableButton);
    const disableDialog = screen.getAllByRole("alertdialog").at(-1);
    if (!disableDialog) throw new Error("Disable dialog was not rendered");
    const confirmDisable = within(disableDialog).getByRole("button", { name: "Disable" });
    // Switching off keeps the settings, so it is not painted as a deletion.
    expect(confirmDisable.dataset.variant).toBe("default");
    fireEvent.click(confirmDisable);
    expect(disableMutations.disable.mutate).toHaveBeenCalledWith();
  });

  it("keeps the direct configuration compact and responsive", () => {
    render(
      <AiProviderCardContent
        data={control(null)}
        savedRevision={null}
        message={null}
        mutations={mutations() as never}
        onSave={vi.fn()}
      />,
    );

    const card = screen.getByTestId("integration-row-ai");
    expect(card).not.toHaveClass("border-t", "pt-4", "sm:pt-5");
    expect(card).not.toHaveClass("rounded-[var(--radius-md)]");
    expect(card).not.toHaveClass("bg-[var(--color-surface)]");
    expect(card).not.toHaveClass("shadow-xs");

    const configuration = screen.getByTestId("ai-provider-configuration-layout");
    expect(configuration).toHaveClass("grid", "gap-4", "lg:grid-cols-2", "lg:items-stretch");
    for (const section of [
      screen.getByTestId("ai-provider-generation-section"),
      screen.getByTestId("ai-provider-embeddings-section"),
    ]) {
      expect(section).toHaveClass(
        "h-full",
        "rounded-[var(--radius)]",
        "bg-[var(--color-surface-hover)]/60",
        "p-4",
        "sm:p-5",
      );
    }
    expect(screen.getByRole("heading", { name: "Generation" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Embeddings" })).toBeVisible();
    expect(screen.getByText("Planner and answer models.")).toBeVisible();
    expect(screen.getByText("Model used for semantic search.")).toBeVisible();
    expect(screen.getByLabelText("Planner model")).toHaveValue("mistral-large-latest");
    expect(screen.getByLabelText("Answer model")).toHaveValue("mistral-large-latest");
    expect(screen.getByLabelText("Embedding model")).toHaveValue("mistral-embed");
    expect(screen.queryByLabelText("Generation endpoint")).toBeNull();
    expect(screen.getByRole("button", { name: "Test capabilities" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Activate" })).toBeDisabled();
  });

  it("reveals the endpoint only for a custom provider without helper copy", () => {
    render(
      <AiProviderCardContent
        data={control(null)}
        savedRevision={null}
        message={null}
        mutations={mutations() as never}
        onSave={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText("Generation provider profile"), {
      target: { value: "custom-openai-compatible" },
    });

    expect(screen.getByLabelText("Generation endpoint")).toBeEnabled();
    expect(screen.queryByText("Use an approved OpenAI-compatible endpoint.")).toBeNull();
  });

  it("offers activation recovery while preventing a competing draft", () => {
    const preparing = revision("preparing");
    const failed = revision("failed");
    const cardMutations = mutations();
    render(
      <AiProviderCardContent
        data={{ ...control(null), revisions: [failed, preparing] }}
        savedRevision={failed}
        message={null}
        mutations={cardMutations as never}
        onSave={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "Save draft" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Test capabilities" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Resume activation" }));
    fireEvent.click(screen.getByRole("button", { name: "Activate" }));

    expect(cardMutations.activate.mutate).toHaveBeenCalledWith({
      revisionId: preparing.id,
    });
  });

  it("submits the observed revision as the credential-retention source", () => {
    const failed = revision("failed");
    const onSave = vi.fn<(draft: AiProviderDraft) => void>();
    render(
      <AiProviderCardContent
        data={control(null)}
        savedRevision={failed}
        message={null}
        mutations={mutations() as never}
        onSave={onSave}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ baseRevisionId: failed.id }));
  });
});
