import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type {
  AiPromptBundleRead,
  AiPromptContents,
  AiPromptFeatureRead,
  AiProviderControlRead,
} from "@weeklyreport/shared";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SessionContext, type SessionState } from "../../../../shared/lib/auth/session-provider";
import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import { AiTab } from "./ai-tab";
import { providerControl } from "./ai-tab-provider.fixtures";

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

type WorkspaceReads = Readonly<{
  catalog?: () => Readonly<{ features: AiPromptFeatureRead[] }>;
  provider?: () => AiProviderControlRead;
  feature?: (featureKey: string) => AiPromptFeatureRead;
}>;

function renderWorkspace(
  feature: AiPromptFeatureRead,
  additionalFeatures: AiPromptFeatureRead[] = [],
  readOverrides?: WorkspaceReads,
) {
  const features = [feature, ...additionalFeatures];
  const reads = { provider: 0, list: 0, feature: 0 };
  const { proxy, captured } = createMockTRPC([
    {
      path: ["admin", "aiProvider", "get"],
      query: () => {
        reads.provider += 1;
        return readOverrides?.provider?.() ?? providerControl;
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
        return readOverrides?.catalog?.() ?? { features };
      },
    },
    {
      path: ["admin", "aiPrompts", "get"],
      queryByInput: (input) => {
        reads.feature += 1;
        const featureKey = (input as { featureKey: string }).featureKey;
        return (
          readOverrides?.feature?.(featureKey) ??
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
  const session: SessionState = {
    user: null,
    organization: { shortName: "Demo", fullName: "Product Team", timeZone: "Europe/Moscow" },
    isLoading: false,
    isAuthenticated: true,
  };
  const Wrapper = ({ children }: { readonly children: ReactNode }) => (
    <SessionContext.Provider value={session}>
      <QueryClientProvider client={queryClient}>
        <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
      </QueryClientProvider>
    </SessionContext.Provider>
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

  it("ignores repeated AI selection and drops it on the next tab change", async () => {
    navigation.search =
      "tab=ai&aiTab=features&aiTab=provider&aiFeature=lead-report-assistant&aiFeature=lead-report-assistant&tag=a&tag=b";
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
    expect(screen.getByRole("tab", { name: "Provider" })).toHaveAttribute("aria-selected", "true");
    await userEvent.setup().click(screen.getByRole("tab", { name: "Features" }));
    expect(screen.getByRole("tab", { name: "Features" })).toHaveAttribute("aria-selected", "true");
    expect(navigation.replace).toHaveBeenCalledWith("/admin?tab=ai&tag=a&tag=b&aiTab=features", {
      scroll: false,
    });
  });

  it("expires an optimistic tab after URL commit before same-tab re-entry", async () => {
    navigation.search = "tab=ai";
    const { rerender } = renderWorkspace(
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
    expect(screen.getByRole("tab", { name: "Features" })).toHaveAttribute("aria-selected", "true");
    expect(navigation.replace).toHaveBeenCalledWith("/admin?tab=ai&aiTab=features", {
      scroll: false,
    });

    navigation.search = "tab=ai&aiTab=features";
    rerender();
    expect(screen.getByRole("tab", { name: "Features" })).toHaveAttribute("aria-selected", "true");

    navigation.search = "tab=ai";
    rerender();
    expect(screen.getByRole("tab", { name: "Provider" })).toHaveAttribute("aria-selected", "true");
  });

  it("retries both initial reads from one alert", async () => {
    const feature = makeFeature(
      makeBundle({ id: CANDIDATE_ID, revision: 2, lifecycle: "draft", hash: HASH_B }),
    );
    let failed = true;
    const read = <T,>(value: T) => {
      if (failed) throw new Error("Read failed");
      return value;
    };
    const { reads } = renderWorkspace(feature, [], {
      provider: () => read(providerControl),
      catalog: () => read({ features: [feature] }),
    });
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Failed to load AI configuration.");
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    const before = { ...reads };
    failed = false;
    await userEvent.click(within(alert).getByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(screen.getByRole("status", { name: "AI readiness" })).toHaveTextContent("1/1 ready");
    });
    expect(reads.provider).toBe(before.provider + 1);
    expect(reads.list).toBe(before.list + 1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows provider and feature readiness outside the tab menu", async () => {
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

    expect(screen.queryByText(/0\/0 ready|Setup required/u)).toBeNull();
    expect(screen.getByText("Loading AI configuration…")).toBeInTheDocument();
    const live = screen.getByRole("status", { name: "AI readiness" });
    expect(live).toHaveAttribute("aria-live", "off");
    const providerTab = await screen.findByRole("tab", { name: "Provider" });
    const featuresTab = screen.getByRole("tab", { name: "Features" });
    expect(screen.getByRole("tablist")).toHaveClass(
      "grid",
      "w-full",
      "grid-cols-[repeat(auto-fit,minmax(min(100%,7.5rem),1fr))]",
    );
    // R58: readiness is a status strip, never part of a tab's name or text.
    const readiness = await screen.findByRole("status", { name: "AI readiness" });
    await waitFor(() => {
      expect(readiness).toHaveTextContent("Provider Ready");
    });
    expect(readiness).toBe(live);
    expect(readiness).toHaveAttribute("aria-live", "polite");
    expect(readiness).toHaveTextContent("Features 1/1 ready");
    expect(providerTab).toHaveTextContent(/^Provider$/);
    expect(featuresTab).toHaveTextContent(/^Features$/);
    expect(within(screen.getByRole("tablist")).queryByText("Ready")).toBeNull();
    expect(screen.queryByText("Active and ready")).toBeNull();
    expect(screen.queryByText(/••••abcd/)).toBeNull();
  });

  it("refreshes feature readiness and selected feature after disabling the provider", async () => {
    const availableFeature = makeFeature(
      makeBundle({
        id: CANDIDATE_ID,
        revision: 2,
        lifecycle: "draft",
        hash: HASH_B,
      }),
    );
    const unavailableFeature: AiPromptFeatureRead = {
      ...availableFeature,
      control: {
        ...availableFeature.control,
        availability: "not_configured",
      },
    };
    let providerAvailable = true;
    const currentFeature = () => (providerAvailable ? availableFeature : unavailableFeature);
    const { captured, reads } = renderWorkspace(availableFeature, [], {
      catalog: () => ({ features: [currentFeature()] }),
      provider: () => ({
        ...providerControl,
        enabled: providerAvailable,
        availability: providerAvailable ? "available" : "not_configured",
      }),
      feature: () => currentFeature(),
    });
    const disableMutation = captured["admin.aiProvider.disable"];
    if (!disableMutation) throw new Error("Disable mutation was not captured");
    disableMutation.mutationFn.mockImplementation(() => {
      providerAvailable = false;
      return Promise.resolve({ disabled: true });
    });
    const user = userEvent.setup();
    await screen.findByRole("tab", { name: "Provider" });
    const readiness = await screen.findByRole("status", { name: "AI readiness" });
    await waitFor(() => {
      expect(readiness).toHaveTextContent("Provider Ready");
    });
    expect(readiness).toHaveTextContent("1/1 ready");
    const initialListReads = reads.list;
    const initialFeatureReads = reads.feature;

    await user.click(screen.getByRole("button", { name: "Disable" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Disable" }));

    await waitFor(() => {
      expect(readiness).toHaveTextContent("Setup required");
    });
    await waitFor(() => {
      expect(readiness).toHaveTextContent("0/1 ready");
    });
    expect(reads.list).toBeGreaterThan(initialListReads);
    expect(reads.feature).toBeGreaterThan(initialFeatureReads);
  });

  it("flags a provider whose report chat failed at request time", async () => {
    renderWorkspace(
      makeFeature(
        makeBundle({
          id: CANDIDATE_ID,
          revision: 2,
          lifecycle: "draft",
          hash: HASH_B,
        }),
      ),
      [],
      {
        provider: () => ({
          ...providerControl,
          runtimeFailure: {
            outcome: "provider_response_incomplete",
            occurredAt: "2026-10-05T12:30:00.000Z",
          },
        }),
      },
    );
    const readiness = await screen.findByRole("status", { name: "AI readiness" });
    await waitFor(() => {
      expect(readiness).toHaveTextContent("Provider Failing");
    });
    expect(await screen.findByTestId("ai-runtime-failure")).toHaveTextContent(
      "cut report chat answers short",
    );
    // The failure time is on the organization clock and names its zone.
    expect(screen.getByTestId("ai-runtime-failure")).toHaveTextContent(/3:30\sPM MSK/);
  });

  it("recovers the feature catalog through the settings retry action", async () => {
    const feature = makeFeature(
      makeBundle({
        id: CANDIDATE_ID,
        revision: 2,
        lifecycle: "draft",
        hash: HASH_B,
      }),
    );
    let catalogAvailable = false;
    const { reads } = renderWorkspace(feature, [], {
      catalog: () => {
        if (!catalogAvailable) throw new Error("catalog unavailable");
        return { features: [feature] };
      },
    });

    const error = await screen.findByText("AI feature catalog could not be loaded.");
    const alert = error.closest('[role="alert"]');
    if (!(alert instanceof HTMLElement)) throw new TypeError("AI settings alert was not rendered");
    const initialReads = reads.list;
    catalogAvailable = true;
    const user = userEvent.setup();
    await user.click(within(alert).getByRole("button", { name: "Retry" }));

    await waitFor(() => {
      expect(reads.list).toBeGreaterThan(initialReads);
    });
    await waitFor(() => {
      expect(screen.getByRole("status", { name: "AI readiness" })).toHaveTextContent("1/1 ready");
    });
  });

  it("supports keyboard navigation into the feature workspace", async () => {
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
    const featuresTab = screen.getByRole("tab", { name: "Features" });
    featuresTab.focus();
    await user.keyboard("{Enter}");
    expect(await screen.findByRole("button", { name: "Report Assistant" })).toBeTruthy();
  });

  it("asks before leaving a changed provider form", async () => {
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
    await user.click(await screen.findByRole("button", { name: "Edit configuration" }));
    const plannerModel = screen.getByLabelText("Planner model");
    await user.clear(plannerModel);
    await user.type(plannerModel, "changed-model");
    await user.click(screen.getByRole("tab", { name: "Features" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(navigation.replace).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect(screen.getByRole("tab", { name: "Provider" })).toHaveAttribute("aria-selected", "true");
    expect(plannerModel).toHaveValue("changed-model");

    render(<a href="/reports">Reports</a>);
    await user.click(screen.getByRole("link", { name: "Reports" }));
    const leave = await screen.findByRole("alertdialog", { name: "Leave without saving?" });
    await user.click(within(leave).getByRole("button", { name: "Stay" }));
    expect(plannerModel).toHaveValue("changed-model");

    await user.click(screen.getByRole("tab", { name: "Features" }));
    const retry = await screen.findByRole("alertdialog");
    await user.click(within(retry).getByRole("button", { name: "Discard" }));
    expect(screen.getByRole("tab", { name: "Features" })).toHaveAttribute("aria-selected", "true");
    expect(navigation.replace).toHaveBeenCalledWith("/admin?tab=ai&aiTab=features", {
      scroll: false,
    });
  });

  it("asks before switching features or tabs drops unsaved prompt edits", async () => {
    navigation.search = "tab=ai";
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
    await user.click(screen.getByRole("tab", { name: "Features" }));
    await screen.findByRole("button", { name: "Report Assistant" });
    const plannerPrompt = screen.getByLabelText("planner prompt");
    await user.clear(plannerPrompt);
    await user.type(plannerPrompt, "unsaved instructions");
    await user.click(screen.getByRole("button", { name: "Summary Assistant" }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect(plannerPrompt).toHaveValue("unsaved instructions");
    await user.click(screen.getByRole("button", { name: "Summary Assistant" }));
    const retry = await screen.findByRole("alertdialog");
    await user.click(within(retry).getByRole("button", { name: "Discard" }));
    expect(await screen.findByLabelText("planner prompt")).toHaveValue(
      "Plan only supported retrieval work 3",
    );
  });
});
