import { act, fireEvent, render, screen, within } from "@testing-library/react";
import type {
  AiProviderConfigurationRead,
  AiProviderControlRead,
  AiProviderDraft,
} from "@weeklyreport/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  useQuery: vi.fn(),
  useTRPC: vi.fn(),
  useAiProviderMutations: vi.fn(),
  useAiProviderMutationsInput: vi.fn(),
  refetch: vi.fn(),
  queryOptions: vi.fn(() => ({ queryKey: ["admin", "aiProvider", "get"] })),
}));

vi.mock("@tanstack/react-query", () => ({
  useQuery: mocks.useQuery,
  onlineManager: { subscribe: () => vi.fn(), isOnline: () => true },
}));

vi.mock("../../../shared/lib/trpc/trpc-context", () => ({
  useTRPC: mocks.useTRPC,
}));

vi.mock("./ai-provider-mutations/ai-provider-mutations", () => ({
  AI_PROVIDER_TEST_QUEUED_MESSAGE: "Provider test queued.",
  providerTestExecutionMessage: vi.fn(() => null),
  useAiProviderMutations: mocks.useAiProviderMutations,
}));

import { AiProviderCard } from "./ai-provider-card";
import { AiProviderForm, toAiProviderForm } from "./ai-provider-form-actions/ai-provider-form";

interface QueryResult {
  readonly data: AiProviderControlRead | undefined;
  readonly isError: boolean;
  readonly isFetching: boolean;
  readonly isLoading: boolean;
  readonly dataUpdatedAt: number;
  readonly refetch: () => void;
}

interface QueryOptions {
  readonly refetchInterval?: (query: {
    readonly state: { readonly data: AiProviderControlRead | undefined };
  }) => number | false;
}

const mutationState = () => ({
  isError: false,
  isPending: false,
  mutate: vi.fn(),
});

const mutations = () => ({
  activate: mutationState(),
  disable: mutationState(),
  discard: mutationState(),
  restore: mutationState(),
  save: mutationState(),
  test: mutationState(),
});

const queryResult = (overrides: Partial<QueryResult> = {}): QueryResult => ({
  data: undefined,
  isError: false,
  isFetching: false,
  isLoading: false,
  dataUpdatedAt: Date.parse("2026-09-20T13:00:00.000Z"),
  refetch: mocks.refetch,
  ...overrides,
});

const dataWithExecutionState = (state: "queued" | "running" | "completed"): AiProviderControlRead =>
  ({
    revisions: [{ latestExecution: { state } }],
  }) as unknown as AiProviderControlRead;

const dataWithPreparationState = (
  lifecycle: AiProviderConfigurationRead["lifecycle"],
  progress: Partial<AiProviderConfigurationRead["progress"] & { finishedAt: Date | null }>,
): AiProviderControlRead =>
  ({
    revisions: [
      {
        lifecycle,
        progress: {
          completed: 0,
          total: 0,
          failed: 0,
          elapsedMs: 0,
          finishedAt: null,
          ...progress,
        },
      },
    ],
  }) as unknown as AiProviderControlRead;

const validatedControl = (): AiProviderControlRead => {
  const finishedAt = new Date("2026-09-20T13:00:00.000Z");
  return {
    enabled: false,
    availability: "not_configured",
    runtimeFailure: null,
    activeRevisionId: null,
    profileCapabilities: [],
    active: null,
    revisions: [
      {
        id: "11111111-1111-4111-8111-111111111111",
        lifecycle: "validated",
        generation: {
          profile: "mistral",
          baseUrl: "https://api.mistral.ai/v1",
          plannerModel: "planner",
          answerModel: "answer",
          reasoningMode: "provider_default",
          reasoningCustomValue: null,
          credentialConfigured: true,
          credentialMaskedSuffix: "••••test",
        },
        embeddings: {
          mode: "reuse_generation",
          model: "embed",
          dimensions: 3,
        },
        generationCompatibilityIdentity: "generation-identity",
        semanticInputVersion: "v1",
        testResult: null,
        latestExecution: null,
        progress: {
          completed: 0,
          total: 0,
          failed: 0,
          elapsedMs: 0,
          finishedAt,
        },
        createdAt: finishedAt,
        updatedAt: finishedAt,
        activatedAt: null,
      },
    ],
  };
};

describe("AiProviderCard wrapper states", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.useTRPC.mockReturnValue({
      admin: { aiProvider: { get: { queryOptions: mocks.queryOptions } } },
    });
    mocks.useAiProviderMutations.mockImplementation((input) => {
      mocks.useAiProviderMutationsInput(input);
      return mutations();
    });
  });

  it("renders loading feedback while the provider query is in flight", () => {
    mocks.useQuery.mockReturnValue(queryResult({ isLoading: true }));

    render(<AiProviderCard />);

    expect(screen.getByText("Loading AI configuration…")).toBeVisible();
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Loading AI configuration…");
    expect(status.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(3);
    expect(status.querySelector("input, select, button, form")).toBeNull();
    expect(status.querySelectorAll("ol li")).toHaveLength(3);
    expect(status.querySelector("[data-action-placeholder],h4,section")).toBeNull();
    expect(screen.getByTestId("ai-neutral-placeholder")).toHaveAttribute("data-slot", "skeleton");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });

  it("exposes retry and disables it while the failed query is refetching", () => {
    mocks.useQuery.mockReturnValue(queryResult({ isError: true, isFetching: false }));

    const { rerender } = render(<AiProviderCard />);
    expect(screen.getByRole("alert")).toHaveTextContent("Failed to load AI configuration.");
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByTestId("ai-neutral-placeholder").parentElement).toHaveClass("invisible");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(mocks.refetch).toHaveBeenCalledTimes(1);

    mocks.useQuery.mockReturnValue(queryResult({ isError: true, isFetching: true }));
    rerender(<AiProviderCard />);

    const retrying = screen.getByRole("button", { name: "Retrying…" });
    expect(retrying).toHaveAttribute("aria-disabled", "true");
    expect(retrying).toHaveAttribute("aria-busy", "true");
  });

  it("keeps loaded configuration with a stale notice on a failed refresh and retries from it", () => {
    mocks.useQuery.mockReturnValue(
      queryResult({
        data: validatedControl(),
        isError: true,
        isFetching: false,
        dataUpdatedAt: Date.parse("2026-09-20T13:00:00.000Z"),
      }),
    );

    render(<AiProviderCard />);

    expect(screen.getByTestId("integration-row-ai")).toBeInTheDocument();
    expect(screen.queryByText("Failed to load AI configuration.")).not.toBeInTheDocument();
    const notice = screen.getByTestId("stale-data-notice");
    expect(within(notice).getByRole("status")).toHaveTextContent(/\d{1,2}:\d{2}/u);
    fireEvent.click(within(notice).getByRole("button", { name: "Retry" }));
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["queued", 1500],
    ["running", 1500],
    ["completed", false],
  ] as const)("uses the expected polling interval for %s executions", (state, expected) => {
    mocks.useQuery.mockReturnValue(queryResult({ isLoading: true }));

    render(<AiProviderCard />);

    const options = mocks.useQuery.mock.calls.at(-1)?.[0] as QueryOptions | undefined;
    const refetchInterval = options?.refetchInterval;

    expect(refetchInterval).toBeTypeOf("function");
    expect(
      refetchInterval?.({
        state: { data: dataWithExecutionState(state) },
      }),
    ).toBe(expected);
  });

  it.each([
    {
      name: "preparing with no discovered work",
      lifecycle: "preparing",
      progress: { completed: 0, total: 0, failed: 0, finishedAt: null },
      expected: 1500,
    },
    {
      name: "preparing with incomplete work",
      lifecycle: "preparing",
      progress: { completed: 2, total: 5, failed: 0, finishedAt: null },
      expected: 1500,
    },
    {
      name: "preparing after zero-work completion",
      lifecycle: "preparing",
      progress: {
        completed: 0,
        total: 0,
        failed: 0,
        finishedAt: new Date("2026-09-20T13:00:00.000Z"),
      },
      expected: false,
    },
    {
      name: "failed preparation",
      lifecycle: "failed",
      progress: {
        completed: 2,
        total: 5,
        failed: 1,
        finishedAt: new Date("2026-09-20T13:00:00.000Z"),
      },
      expected: false,
    },
    {
      name: "validated revision",
      lifecycle: "validated",
      progress: { completed: 5, total: 5, failed: 0, finishedAt: null },
      expected: false,
    },
  ] as const)(
    "uses the expected polling interval for $name",
    ({ lifecycle, progress, expected }) => {
      mocks.useQuery.mockReturnValue(queryResult({ isLoading: true }));

      render(<AiProviderCard />);

      const options = mocks.useQuery.mock.calls.at(-1)?.[0] as QueryOptions | undefined;
      const refetchInterval = options?.refetchInterval;

      expect(refetchInterval).toBeTypeOf("function");
      expect(
        refetchInterval?.({
          state: {
            data: dataWithPreparationState(lifecycle, progress),
          },
        }),
      ).toBe(expected);
    },
  );

  it("polls when any revision still has unfinished preparation", () => {
    mocks.useQuery.mockReturnValue(queryResult({ isLoading: true }));

    render(<AiProviderCard />);

    const options = mocks.useQuery.mock.calls.at(-1)?.[0] as QueryOptions | undefined;
    const refetchInterval = options?.refetchInterval;

    expect(refetchInterval).toBeTypeOf("function");
    expect(
      refetchInterval?.({
        state: {
          data: {
            revisions: [
              dataWithPreparationState("failed", {
                completed: 5,
                total: 5,
                failed: 1,
                finishedAt: new Date("2026-09-20T13:00:00.000Z"),
              }).revisions[0],
              dataWithPreparationState("preparing", {
                completed: 2,
                total: 5,
                failed: 0,
                finishedAt: null,
              }).revisions[0],
            ],
          } as AiProviderControlRead,
        },
      }),
    ).toBe(1500);
  });

  it("polls cached validated data while activation or restore is pending", () => {
    const validated = validatedControl();
    mocks.useQuery.mockReturnValue(queryResult({ data: validated }));

    const { rerender } = render(<AiProviderCard />);
    const interval = () => {
      const options = mocks.useQuery.mock.calls.at(-1)?.[0] as QueryOptions | undefined;
      return options?.refetchInterval?.({ state: { data: validated } });
    };
    const input = mocks.useAiProviderMutationsInput.mock.calls.at(-1)?.[0] as {
      onActivationPendingChange: (operation: "activate" | "restore", pending: boolean) => void;
    };

    expect(interval()).toBe(false);

    act(() => {
      input.onActivationPendingChange("activate", true);
    });
    rerender(<AiProviderCard />);
    expect(interval()).toBe(1500);

    act(() => {
      input.onActivationPendingChange("restore", true);
    });
    act(() => {
      input.onActivationPendingChange("activate", false);
    });
    rerender(<AiProviderCard />);
    expect(interval()).toBe(1500);

    act(() => {
      input.onActivationPendingChange("restore", false);
    });
    rerender(<AiProviderCard />);
    expect(interval()).toBe(false);
  });
});

describe("AI provider custom reasoning correction", () => {
  it("clears the invalid marker after correcting the missing custom reasoning value", () => {
    const onSave = vi.fn<(draft: AiProviderDraft) => void>();
    const { container } = render(
      <AiProviderForm
        initial={toAiProviderForm(null)}
        revision={null}
        revisionId={null}
        availability="not_configured"
        profileCapabilities={[{ profile: "mistral", roles: ["generation", "embeddings"] }]}
        busy={false}
        savePending={false}
        testPending={false}
        activatePending={false}
        disablePending={false}
        onSave={onSave}
        onTest={vi.fn()}
        onActivate={vi.fn()}
        onDisable={vi.fn()}
        onCancelEdit={undefined}
      />,
    );
    fireEvent.change(screen.getByLabelText("Generation reasoning"), {
      target: { value: "custom" },
    });
    const form = container.querySelector("form");
    if (!form) throw new Error("Provider form is missing");
    fireEvent.submit(form);
    const input = screen.getByLabelText("Custom reasoning value");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a custom reasoning value.");
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: " ".repeat(3) } });
    expect(input).toHaveAttribute("aria-invalid", "true");
    fireEvent.change(screen.getByLabelText("Planner model"), {
      target: { value: "synthetic-planner" },
    });
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a custom reasoning value.");

    fireEvent.change(screen.getByLabelText("Generation reasoning"), {
      target: { value: "off" },
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Generation reasoning"), {
      target: { value: "custom" },
    });
    const correctedInput = screen.getByLabelText("Custom reasoning value");
    expect(correctedInput).not.toHaveAttribute("aria-invalid");
    fireEvent.submit(form);
    expect(correctedInput).toHaveAttribute("aria-invalid", "true");
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.change(correctedInput, { target: { value: "low" } });

    expect(correctedInput).not.toHaveAttribute("aria-invalid");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.submit(form);
    expect(onSave).toHaveBeenCalledOnce();
    expect(onSave.mock.calls[0]?.[0].generation).toMatchObject({
      reasoningMode: "custom",
      reasoningCustomValue: "low",
      plannerModel: "synthetic-planner",
    });
  });
});

describe("AI provider disable from the form", () => {
  it("confirms switching off without the deletion colour", () => {
    const onDisable = vi.fn();
    render(
      <AiProviderForm
        initial={toAiProviderForm(null)}
        revision={null}
        revisionId={null}
        availability="available"
        profileCapabilities={[{ profile: "mistral", roles: ["generation", "embeddings"] }]}
        busy={false}
        savePending={false}
        testPending={false}
        activatePending={false}
        disablePending={false}
        onSave={vi.fn()}
        onTest={vi.fn()}
        onActivate={vi.fn()}
        onDisable={onDisable}
        onCancelEdit={undefined}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Disable" }));
    const dialog = screen.getByRole("alertdialog");
    const confirm = within(dialog).getByRole("button", { name: "Disable" });
    expect(confirm.dataset.variant).toBe("default");
    fireEvent.click(confirm);
    expect(onDisable).toHaveBeenCalledOnce();
  });
});
