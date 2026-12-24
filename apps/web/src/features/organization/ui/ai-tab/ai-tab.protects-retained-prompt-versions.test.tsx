import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  AI_PROVIDER_PROFILE_CAPABILITIES,
  type AiPromptBundleRead,
  type AiPromptContents,
  type AiPromptFeatureRead,
  type AiProviderConfigurationRead,
  type AiProviderControlRead,
} from "@weeklyreport/shared";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import { AiTab } from "./ai-tab";

const toastSuccess = vi.fn();
const toastError = vi.fn();
vi.mock("sonner", () => ({
  toast: {
    success: (...args: unknown[]) => toastSuccess(...args) as unknown,
    error: (...args: unknown[]) => toastError(...args) as unknown,
    info: vi.fn(),
  },
}));

const navigation = vi.hoisted(() => ({
  search: "tab=settings",
  replace: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: navigation.replace }),
  usePathname: () => "/admin",
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

const ACTIVE_ID = "11111111-1111-4111-8111-111111111111";
const CANDIDATE_ID = "22222222-2222-4222-8222-222222222222";
const PROVIDER_ID = "33333333-3333-4333-8333-333333333333";
const HASH_A = "a".repeat(64);
const HASH_B = "b".repeat(64);
const SLOT_KEYS = ["planner", "planner-repair", "grounded-answer", "citation-repair"] as const;

const makeBundle = (
  input: Readonly<{
    id: string;
    revision: number;
    lifecycle: AiPromptBundleRead["lifecycle"];
    hash: string;
    servingStatus?: AiPromptBundleRead["servingStatus"];
    featureKey?: string;
  }>,
): AiPromptBundleRead => {
  const instructions: AiPromptContents = {
    planner: `Plan only supported retrieval work ${input.revision}`,
    "planner-repair": `Repair the plan without broadening scope ${input.revision}`,
    "grounded-answer": `Answer from the supplied evidence ${input.revision}`,
    "citation-repair": `Repair citations from allowed sources ${input.revision}`,
  };
  const lockedCoreSnapshot = Object.fromEntries(
    SLOT_KEYS.map((slot) => [slot, `Locked safety core for ${slot}`]),
  ) as AiPromptBundleRead["lockedCoreSnapshot"];
  return {
    id: input.id,
    featureKey: (input.featureKey ?? "lead-report-assistant") as AiPromptBundleRead["featureKey"],
    revision: input.revision,
    baseRevisionId: input.revision === 1 ? null : ACTIVE_ID,
    coreContractVersion: "report-assistant/core/v1",
    composerVersion: "report-assistant/composer/v1",
    servingContractVersion: "report-assistant/editor-serving/v1",
    servingStatus: input.servingStatus ?? "current",
    lockedCoreSnapshot,
    promptContents: instructions,
    slots: SLOT_KEYS.map((slot) => ({
      slot,
      lockedCore: lockedCoreSnapshot[slot],
      promptContents: instructions[slot],
      effectivePrompt: `${lockedCoreSnapshot[slot]}\n---\n${instructions[slot]}`,
    })),
    effectiveContentHash: input.hash,
    lifecycle: input.lifecycle,
    createdAt: new Date("2026-08-10T00:00:00.000Z"),
    updatedAt: new Date("2026-08-11T00:00:00.000Z"),
    activatedAt: input.lifecycle === "active" ? new Date("2026-08-10T00:00:00.000Z") : null,
    supersededAt: input.lifecycle === "superseded" ? new Date("2026-08-11T00:00:00.000Z") : null,
  };
};

const provider: AiProviderConfigurationRead = {
  id: PROVIDER_ID,
  lifecycle: "active",
  generation: {
    profile: "mistral",
    baseUrl: "https://api.mistral.ai/v1",
    plannerModel: "planner",
    answerModel: "answer",
    reasoningMode: "provider_default",
    reasoningCustomValue: null,
    credentialConfigured: true,
    credentialMaskedSuffix: "••••abcd",
  },
  embeddings: {
    mode: "reuse_generation",
    model: "embed",
    dimensions: 1024,
  },
  generationCompatibilityIdentity: "generation-identity",
  semanticInputVersion: "report-assistant/v1",
  testResult: null,
  progress: {
    completed: 0,
    total: 0,
    failed: 0,
    elapsedMs: 0,
    finishedAt: null,
  },
  createdAt: new Date("2026-08-10T00:00:00.000Z"),
  updatedAt: new Date("2026-08-10T00:00:00.000Z"),
  activatedAt: new Date("2026-08-10T00:00:00.000Z"),
};

const providerControl: AiProviderControlRead = {
  enabled: true,
  availability: "available",
  runtimeFailure: null,
  activeRevisionId: provider.id,
  profileCapabilities: AI_PROVIDER_PROFILE_CAPABILITIES.map(({ profile, roles }) => ({
    profile,
    roles: [...roles],
  })),
  active: provider,
  revisions: [provider],
};

const makeFeature = (
  candidate: AiPromptBundleRead,
  featureKey = "lead-report-assistant",
): AiPromptFeatureRead => {
  const active = makeBundle({
    id: ACTIVE_ID,
    revision: 1,
    lifecycle: "active",
    hash: HASH_A,
    featureKey,
  });
  return {
    featureKey: featureKey as AiPromptFeatureRead["featureKey"],
    displayName: featureKey === "lead-report-assistant" ? "Report Assistant" : "Summary Assistant",
    description: "Answer lead questions from authorized weekly report evidence.",
    slots: SLOT_KEYS.map((slot) => ({
      slot,
      displayName: slot,
      required: true,
    })),
    control: {
      featureKey: featureKey as AiPromptFeatureRead["featureKey"],
      activeRevisionId: active.id,
      activeBundle: active,
      latestRevision: candidate,
      history: [candidate, active],
      availability: "available",
    },
  };
};

function renderWorkspace(
  feature: AiPromptFeatureRead,
  additionalFeatures: AiPromptFeatureRead[] = [],
  overrides: Readonly<{
    catalog?: () => Readonly<{ features: AiPromptFeatureRead[] }>;
    provider?: () => AiProviderControlRead;
    feature?: (featureKey: string) => AiPromptFeatureRead;
  }> = {},
) {
  const features = [feature, ...additionalFeatures];
  const reads = { provider: 0, list: 0, feature: 0 };
  const { proxy, captured } = createMockTRPC([
    {
      path: ["admin", "aiProvider", "get"],
      query: () => {
        reads.provider += 1;
        return overrides.provider?.() ?? providerControl;
      },
    },
    { path: ["admin", "aiProvider", "save"], mutation: true },
    { path: ["admin", "aiProvider", "test"], mutation: true },
    { path: ["admin", "aiProvider", "activate"], mutation: true },
    { path: ["admin", "aiProvider", "disable"], mutation: true },
    { path: ["admin", "aiProvider", "restore"], mutation: true },
    { path: ["admin", "aiProvider", "discard"], mutation: true },
    {
      path: ["admin", "aiPrompts", "list"],
      query: () => {
        reads.list += 1;
        return overrides.catalog?.() ?? { features };
      },
    },
    {
      path: ["admin", "aiPrompts", "get"],
      queryByInput: (input) => {
        reads.feature += 1;
        const featureKey = (input as { featureKey: string }).featureKey;
        return (
          overrides.feature?.(featureKey) ??
          features.find((candidate) => candidate.featureKey === featureKey) ??
          feature
        );
      },
    },
    { path: ["admin", "aiPrompts", "draft"], mutation: true },
    { path: ["admin", "aiPrompts", "activate"], mutation: true },
    { path: ["admin", "aiPrompts", "restore"], mutation: true },
    { path: ["admin", "aiPrompts", "discard"], mutation: true },
  ]);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  const Wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
    </QueryClientProvider>
  );
  const view = render(<AiTab />, { wrapper: Wrapper });
  return {
    captured,
    reads,
    rerender: () => {
      view.rerender(<AiTab />);
    },
  };
}

describe("AiTab", () => {
  beforeEach(() => {
    toastSuccess.mockReset();
    toastError.mockReset();
    navigation.search = "tab=settings";
    navigation.replace.mockReset();
  });

  it("protects retained prompt versions and keeps restore available", async () => {
    renderWorkspace(
      makeFeature(
        makeBundle({
          id: CANDIDATE_ID,
          revision: 2,
          lifecycle: "superseded",
          hash: HASH_B,
        }),
      ),
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("tab", { name: "Features" }));
    await screen.findByRole("button", { name: "Report Assistant" });

    expect(screen.getByRole("button", { name: "Restore" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Discard" })).toBeNull();
    const plannerPrompt = screen.getByLabelText("planner prompt");
    await user.clear(plannerPrompt);
    await user.type(plannerPrompt, "Keep this retained revision locally.");
    expect(screen.getByRole("button", { name: "Restore" })).toBeDisabled();
  });

  it("keeps an incompatible history entry inspectable but disables serving actions", async () => {
    renderWorkspace(
      makeFeature(
        makeBundle({
          id: CANDIDATE_ID,
          revision: 2,
          lifecycle: "superseded",
          hash: HASH_B,
          servingStatus: "incompatible",
        }),
      ),
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("tab", { name: "Features" }));
    await screen.findByRole("button", { name: "Report Assistant" });

    expect(screen.getByTestId("ai-prompt-serving-status")).toHaveTextContent(
      "Incompatible serving snapshot",
    );
    expect(screen.getByRole("button", { name: "Restore" })).toBeDisabled();
  });

  it("never carries unsaved instructions across feature selection", async () => {
    const featureA = makeFeature(
      makeBundle({
        id: CANDIDATE_ID,
        revision: 2,
        lifecycle: "draft",
        hash: HASH_B,
        featureKey: "lead-report-assistant",
      }),
    );
    const featureB = makeFeature(
      makeBundle({
        id: "44444444-4444-4444-8444-444444444444",
        revision: 3,
        lifecycle: "draft",
        hash: HASH_B,
        featureKey: "report-summary-assistant",
      }),
      "report-summary-assistant",
    );
    const { captured } = renderWorkspace(featureA, [featureB]);
    const draftMutation = captured["admin.aiPrompts.draft"];
    if (!draftMutation) throw new Error("Draft mutation was not captured");
    draftMutation.mutationFn.mockResolvedValue(featureB.control.latestRevision);
    const user = userEvent.setup();
    await user.click(screen.getByRole("tab", { name: "Features" }));
    await screen.findByRole("button", { name: "Report Assistant" });
    const plannerPrompt = screen.getByLabelText("planner prompt");
    await user.clear(plannerPrompt);
    await user.type(plannerPrompt, "A-only unsaved instructions");

    await user.click(screen.getByRole("button", { name: "Summary Assistant" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Discard" }));
    expect(await screen.findByRole("button", { name: "Summary Assistant" })).toBeTruthy();
    expect(screen.getByLabelText("planner prompt")).not.toHaveValue("A-only unsaved instructions");
    expect(screen.getByLabelText("planner prompt")).toHaveValue(
      "Plan only supported retrieval work 3",
    );
    const summaryPlannerPrompt = screen.getByLabelText("planner prompt");
    await user.clear(summaryPlannerPrompt);
    await user.type(summaryPlannerPrompt, "B-only saved instructions");
    await user.click(screen.getByRole("button", { name: "Save Draft" }));
    await waitFor(() => {
      expect(draftMutation.calls).toContainEqual({
        featureKey: "report-summary-assistant",
        baseRevisionId: ACTIVE_ID,
        promptContents: {
          planner: "B-only saved instructions",
          "planner-repair": "Repair the plan without broadening scope 3",
          "grounded-answer": "Answer from the supplied evidence 3",
          "citation-repair": "Repair citations from allowed sources 3",
        },
      });
    });
  });

  it("keeps Save Draft unavailable with a reason until prompt edits change the revision", async () => {
    navigation.search = "tab=ai";
    renderWorkspace(
      makeFeature(
        makeBundle({
          id: CANDIDATE_ID,
          revision: 2,
          lifecycle: "draft",
          hash: HASH_B,
        }),
      ),
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole("tab", { name: "Features" }));
    await screen.findByRole("button", { name: "Report Assistant" });
    const save = screen.getByRole("button", { name: "Save Draft" });
    expect(save).toBeDisabled();
    expect(save).toHaveAccessibleDescription("No changes to save.");
    const plannerPrompt = screen.getByLabelText<HTMLTextAreaElement>("planner prompt");
    const original = plannerPrompt.value;
    await user.clear(plannerPrompt);
    await user.type(plannerPrompt, "A changed planner prompt");
    expect(save).toBeEnabled();
    await user.clear(plannerPrompt);
    await user.type(plannerPrompt, original);
    expect(save).toBeDisabled();
  });

  it("treats the resolved default feature as already selected before the URL names it", async () => {
    navigation.search = "tab=ai&aiTab=features";
    const featureA = makeFeature(
      makeBundle({
        id: CANDIDATE_ID,
        revision: 2,
        lifecycle: "draft",
        hash: HASH_B,
        featureKey: "lead-report-assistant",
      }),
    );
    const featureB = makeFeature(
      makeBundle({
        id: "44444444-4444-4444-8444-444444444444",
        revision: 3,
        lifecycle: "draft",
        hash: HASH_B,
        featureKey: "report-summary-assistant",
      }),
      "report-summary-assistant",
    );
    renderWorkspace(featureA, [featureB]);
    const user = userEvent.setup();
    await screen.findByRole("button", { name: "Report Assistant" });
    const plannerPrompt = await screen.findByLabelText("planner prompt");
    await user.clear(plannerPrompt);
    await user.type(plannerPrompt, "kept edit");
    await user.click(screen.getByRole("button", { name: "Report Assistant" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(plannerPrompt).toHaveValue("kept edit");
    await user.click(screen.getByRole("button", { name: "Summary Assistant" }));
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
    expect(plannerPrompt).toHaveValue("kept edit");
  });
});

it("keeps prompt discard pending feedback until the deferred mutation settles", async () => {
  navigation.search = "tab=settings";
  const feature = makeFeature(
    makeBundle({
      id: CANDIDATE_ID,
      revision: 2,
      lifecycle: "failed",
      hash: HASH_B,
    }),
  );
  const { captured } = renderWorkspace(feature);
  const mutation = captured["admin.aiPrompts.discard"];
  if (!mutation) throw new Error("Missing discard mutation fixture");
  let resolveDiscard: ((value: AiPromptBundleRead) => void) | undefined;
  const pending = new Promise<AiPromptBundleRead>((resolve) => {
    resolveDiscard = resolve;
  });
  mutation.mutationFn.mockReturnValue(pending);
  const user = userEvent.setup();
  await user.click(screen.getByRole("tab", { name: "Features" }));
  await screen.findByRole("button", { name: "Report Assistant" });
  await user.click(screen.getByRole("button", { name: "Discard" }));
  await user.click(
    within(screen.getByRole("alertdialog")).getByRole("button", {
      name: "Discard",
    }),
  );
  // The page behind the open window is out of reach for assistive technology.
  await waitFor(() => {
    expect(screen.getByRole("button", { name: "Save Draft", hidden: true })).toBeDisabled();
  });
  const discarding = within(screen.getByRole("alertdialog")).getByRole("button", {
    name: "Discarding…",
  });
  expect(discarding).toHaveAttribute("aria-disabled", "true");
  expect(discarding).toHaveAttribute("aria-busy", "true");
  expect(mutation.mutationFn).toHaveBeenCalledTimes(1);
  expect(mutation.calls).toEqual([
    { featureKey: "lead-report-assistant", revisionId: CANDIDATE_ID },
  ]);
  const active = feature.control.activeBundle;
  if (!active) throw new Error("Missing active bundle fixture");
  await act(async () => {
    resolveDiscard?.(active);
    await pending;
  });
  await waitFor(() => {
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });
  expect(screen.queryByRole("button", { name: "Discard" })).toBeNull();
});
