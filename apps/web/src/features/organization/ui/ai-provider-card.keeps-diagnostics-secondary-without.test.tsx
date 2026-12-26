import { fireEvent, render, screen, within } from "@testing-library/react";
import {
  type AiProviderConfigurationRead,
  type AiProviderDraft,
  aiProviderDraftSchema,
} from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { AiProviderCardContent } from "./ai-provider-card";
import { control, revision } from "./ai-provider-card.fixtures";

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
  it("keeps diagnostics secondary without a redundant provider status row", () => {
    const active = revision("active");
    render(
      <AiProviderCardContent
        data={control(active)}
        savedRevision={null}
        message={null}
        mutations={mutations() as never}
        onSave={vi.fn<(draft: AiProviderDraft) => void>()}
      />,
    );

    expect(screen.queryByRole("heading", { name: "AI provider" })).not.toBeInTheDocument();
    expect(screen.queryByText("Connect the models used by report AI.")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Toggle AI provider settings" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByTestId("integration-ai-status")).not.toBeInTheDocument();

    const diagnostics = screen.getByTestId("ai-provider-diagnostics");
    const summary = within(diagnostics)
      .getByText("Diagnostics", { exact: true })
      .closest("summary");
    expect(summary).not.toBeNull();
    if (!summary) {
      throw new Error("Diagnostics summary is missing");
    }
    const panelId = summary.getAttribute("aria-controls");
    expect(panelId).toBeTruthy();
    const panel = panelId ? document.getElementById(panelId) : null;
    expect(panel).not.toBeNull();
    if (!panel) {
      throw new Error("Diagnostics panel is missing");
    }
    expect(summary).toHaveAttribute("id");
    expect(summary).toHaveAttribute("aria-controls", panel.id);
    expect(summary).toHaveAttribute("aria-expanded", "false");
    expect(panel).toHaveAttribute("role", "region");
    expect(panel).toHaveAttribute("aria-labelledby", summary.id);
    expect(panel).toHaveAttribute("aria-hidden", "true");
    expect(diagnostics).not.toHaveAttribute("open");
    expect(screen.getByTestId("ai-provider-active-summary")).toHaveTextContent(
      "Credentials are saved securely and remain masked.",
    );
    expect(screen.queryByLabelText("Generation credential")).not.toBeInTheDocument();
    expect(screen.queryByText("••••test")).not.toBeInTheDocument();
    fireEvent.click(within(diagnostics).getByText("Diagnostics", { exact: true }));
    expect(diagnostics).toHaveAttribute("open");
    expect(summary).toHaveAttribute("aria-expanded", "true");
    expect(panel).toHaveAttribute("aria-hidden", "false");
    expect(screen.getByText("••••test")).toBeInTheDocument();
  });

  it("shows a safe alert when discard fails", () => {
    const active = revision("active");
    const failed = revision("failed");
    const cardMutations = mutations();
    cardMutations.discard.isError = true;
    render(
      <AiProviderCardContent
        data={{ ...control(active), revisions: [active, failed] }}
        savedRevision={failed}
        message="The attempt could not be discarded."
        operationFailed
        mutations={cardMutations as never}
        onSave={vi.fn()}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("The attempt could not be discarded.");
  });

  it("shows the current save error instead of an inconsistent historical result", () => {
    const failed = revision("failed");
    const historical: AiProviderConfigurationRead = {
      ...failed,
      latestExecution: {
        id: "22222222-2222-4222-8222-222222222222",
        testSuiteVersion: "provider-test-v1",
        state: "completed",
        outcome: "passed",
        failureCode: null,
        checks: [],
        requestedAt: new Date("2026-08-12T00:00:00.000Z"),
        startedAt: new Date("2026-08-12T00:00:01.000Z"),
        completedAt: new Date("2026-08-12T00:00:02.000Z"),
      },
    };
    const cardMutations = mutations();
    cardMutations.save.isError = true;

    render(
      <AiProviderCardContent
        data={{ ...control(null), revisions: [historical] }}
        savedRevision={null}
        message="Provider endpoint is not allowlisted"
        operationFailed
        mutations={cardMutations as never}
        onSave={vi.fn()}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Provider endpoint is not allowlisted");
  });

  it("shows current successful operation feedback over a historical result", () => {
    const failed = revision("failed");
    const historical: AiProviderConfigurationRead = {
      ...failed,
      latestExecution: {
        id: "22222222-2222-4222-8222-222222222222",
        testSuiteVersion: "provider-test-v1",
        state: "completed",
        outcome: "passed",
        failureCode: null,
        checks: [],
        requestedAt: new Date("2026-08-12T00:00:00.000Z"),
        startedAt: new Date("2026-08-12T00:00:01.000Z"),
        completedAt: new Date("2026-08-12T00:00:02.000Z"),
      },
    };

    render(
      <AiProviderCardContent
        data={{ ...control(null), revisions: [historical] }}
        savedRevision={null}
        message="Draft saved. Test it before activation."
        mutations={mutations() as never}
        onSave={vi.fn()}
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent("Draft saved. Test it before activation.");
  });

  it("does not render a stale mutation error as an alert after a later success", () => {
    const cardMutations = mutations();
    cardMutations.discard.isError = true;

    render(
      <AiProviderCardContent
        data={control(null)}
        savedRevision={null}
        message="Draft saved. Test it before activation."
        mutations={cardMutations as never}
        onSave={vi.fn()}
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent("Draft saved. Test it before activation.");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("switches Groq generation to a valid separate embedding connection", () => {
    const onSave = vi.fn<(draft: AiProviderDraft) => void>();
    render(
      <AiProviderCardContent
        data={control(null)}
        savedRevision={null}
        message={null}
        mutations={mutations() as never}
        onSave={onSave}
      />,
    );

    fireEvent.change(screen.getByLabelText("Generation provider profile"), {
      target: { value: "groq" },
    });

    const embeddingMode = screen.getByLabelText("Embedding connection mode");
    expect(embeddingMode).toHaveValue("separate");
    expect(embeddingMode).toBeDisabled();
    expect(
      screen.getByText(
        "The selected generation provider does not support embeddings. Configure a separate embedding provider.",
      ),
    ).toBeTruthy();
    expect(
      within(embeddingMode).queryByRole("option", {
        name: "Same connection as generation",
      }),
    ).toBeNull();

    fireEvent.change(screen.getByLabelText("Planner model"), {
      target: { value: "groq-planner" },
    });
    fireEvent.change(screen.getByLabelText("Answer model"), {
      target: { value: "groq-answer" },
    });
    fireEvent.change(screen.getByLabelText("Embedding model"), {
      target: { value: "mistral-embed" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

    const draft = onSave.mock.calls[0]?.[0];
    expect(draft?.embeddings).toMatchObject({
      mode: "separate",
      profile: "mistral",
    });
    expect(aiProviderDraftSchema.safeParse(draft).success).toBe(true);
  });

  it("replaces the queued mutation snapshot with the terminal polled execution", () => {
    const failed = revision("failed");
    const queued: AiProviderConfigurationRead = {
      ...failed,
      latestExecution: {
        id: "22222222-2222-4222-8222-222222222222",
        testSuiteVersion: "provider-test-v1",
        state: "queued",
        outcome: null,
        failureCode: null,
        checks: [],
        requestedAt: new Date("2026-08-12T00:00:00.000Z"),
        startedAt: null,
        completedAt: null,
      },
    };
    const inconclusive: AiProviderConfigurationRead = {
      ...failed,
      latestExecution: {
        id: "22222222-2222-4222-8222-222222222222",
        testSuiteVersion: "provider-test-v1",
        checks: [],
        requestedAt: new Date("2026-08-12T00:00:00.000Z"),
        state: "completed",
        outcome: "inconclusive",
        failureCode: "provider_transient_failure",
        startedAt: new Date("2026-08-12T00:00:01.000Z"),
        completedAt: new Date("2026-08-12T00:00:02.000Z"),
      },
    };

    render(
      <AiProviderCardContent
        data={{ ...control(null), revisions: [inconclusive] }}
        savedRevision={queued}
        message="Provider test queued."
        mutations={mutations() as never}
        onSave={vi.fn()}
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      "The provider test could not be completed because the provider is temporarily unavailable. Retry the test.",
    );
  });

  it("shows provider lanes without obsolete feature diagnostics", () => {
    const candidate: AiProviderConfigurationRead = {
      ...revision("draft"),
      testResult: {
        status: "inconclusive",
        generation: {
          status: "passed",
          capabilities: [{ capability: "planner_tool_call", status: "passed" }],
        },
        embeddings: { status: "passed", capabilities: [] },
        testedAt: new Date("2026-08-13T08:42:34.000Z"),
      },
      latestExecution: {
        id: "22222222-2222-4222-8222-222222222222",
        testSuiteVersion: "provider-test-v1",
        state: "completed",
        outcome: "inconclusive",
        failureCode: null,
        checks: [],
        requestedAt: new Date("2026-08-13T08:42:30.000Z"),
        startedAt: new Date("2026-08-13T08:42:31.000Z"),
        completedAt: new Date("2026-08-13T08:42:34.000Z"),
      },
    };

    render(
      <AiProviderCardContent
        data={{ ...control(null), revisions: [candidate] }}
        savedRevision={candidate}
        message={null}
        mutations={mutations() as never}
        onSave={vi.fn()}
      />,
    );

    const results = screen.getByRole("group", { name: "AI provider capability results" });
    expect(results).toBe(screen.getByTestId("ai-capability-results"));
    expect(results).toHaveTextContent("Generation: Passed");
    expect(screen.getByTestId("ai-capability-results")).toHaveTextContent(
      "Embeddings: Same connection as Generation · Passed",
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "The provider test could not be completed because the provider is temporarily unavailable. Retry the test.",
    );
    expect(screen.queryByText("The provider capability test failed.")).toBeNull();
  });

  it("attributes tool generation failure to the planner instead of authentication", () => {
    const failed: AiProviderConfigurationRead = {
      ...revision("failed"),
      testResult: {
        status: "failed",
        generation: {
          status: "failed",
          capabilities: [
            {
              capability: "planner_tool_call",
              status: "failed",
              failureCode: "tool_use_failed",
            },
          ],
        },
        embeddings: { status: "passed", capabilities: [] },
        testedAt: new Date("2026-08-13T08:57:54.000Z"),
      },
      latestExecution: {
        id: "22222222-2222-4222-8222-222222222222",
        testSuiteVersion: "provider-test-v1",
        state: "completed",
        outcome: "incompatible",
        failureCode: "tool_use_failed",
        checks: [],
        requestedAt: new Date("2026-08-13T08:57:50.000Z"),
        startedAt: new Date("2026-08-13T08:57:51.000Z"),
        completedAt: new Date("2026-08-13T08:57:54.000Z"),
      },
    };

    render(
      <AiProviderCardContent
        data={{ ...control(null), revisions: [failed] }}
        savedRevision={failed}
        message={null}
        mutations={mutations() as never}
        onSave={vi.fn()}
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      "Generation · Planner tool call: The model did not produce a valid tool call after retry.",
    );
    expect(screen.getByRole("status")).not.toHaveTextContent("Authentication");
  });

  it("submits the selected normalized reasoning mode", () => {
    const onSave = vi.fn<(draft: AiProviderDraft) => void>();
    render(
      <AiProviderCardContent
        data={control(null)}
        savedRevision={null}
        message={null}
        mutations={mutations() as never}
        onSave={onSave}
      />,
    );

    fireEvent.change(screen.getByLabelText("Generation reasoning"), {
      target: { value: "custom" },
    });
    fireEvent.change(screen.getByLabelText("Custom reasoning value"), {
      target: { value: "deep" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

    const savedDraft = onSave.mock.calls[0]?.[0];
    expect(savedDraft?.generation.reasoningMode).toBe("custom");
    expect(savedDraft?.generation.reasoningCustomValue).toBe("deep");
  });

  it("explains when custom reasoning has no value", () => {
    render(
      <AiProviderCardContent
        data={control(null)}
        savedRevision={null}
        message={null}
        mutations={mutations() as never}
        onSave={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText("Generation reasoning"), {
      target: { value: "custom" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Enter a custom reasoning value.");
  });

  it("reveals a separate embedding connection with role-filtered profiles", () => {
    const onSave = vi.fn<(draft: AiProviderDraft) => void>();
    render(
      <AiProviderCardContent
        data={control(null)}
        savedRevision={null}
        message={null}
        mutations={mutations() as never}
        onSave={onSave}
      />,
    );

    fireEvent.change(screen.getByLabelText("Embedding connection mode"), {
      target: { value: "separate" },
    });
    const embeddingProfile = screen.getByLabelText("Embeddings provider profile");
    const embeddingProfiles = Array.from(embeddingProfile.querySelectorAll("option")).map(
      ({ value }) => value,
    );
    expect(embeddingProfiles).not.toContain("groq");
    expect(embeddingProfiles).toContain("jina");
    fireEvent.change(screen.getByLabelText("Embedding model"), {
      target: { value: "jina-embeddings-v3" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        embeddings: {
          mode: "separate",
          profile: "mistral",
          model: "jina-embeddings-v3",
        },
      }),
    );
  });

  it("disables Save draft with a reason until an active configuration changes", () => {
    const active = revision("active");
    render(
      <AiProviderCardContent
        data={control(active)}
        savedRevision={null}
        message={null}
        mutations={mutations() as never}
        onSave={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Edit configuration" }));
    const save = screen.getByRole("button", { name: "Save draft" });
    expect(save).toBeDisabled();
    expect(save).toHaveAccessibleDescription("No changes to save.");

    fireEvent.change(screen.getByLabelText("Planner model"), { target: { value: "changed" } });
    expect(save).toBeEnabled();
  });

  it("keeps Save draft available for first setup and a failed revision", () => {
    const { unmount } = render(
      <AiProviderCardContent
        data={control(null)}
        savedRevision={null}
        message={null}
        mutations={mutations() as never}
        onSave={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Save draft" })).toBeEnabled();
    unmount();

    const failed = revision("failed");
    render(
      <AiProviderCardContent
        data={{ ...control(null), revisions: [failed] }}
        savedRevision={failed}
        message={null}
        mutations={mutations() as never}
        onSave={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Save draft" })).toBeEnabled();
  });
});
