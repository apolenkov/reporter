import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { screen, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import type { JSX } from "react";
import { toast } from "sonner";
import { expect, type Mock, vi } from "vitest";

import { SessionContext } from "../../../../../../shared/lib/auth/session-provider";
import { TRPCProxyContext } from "../../../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../../../test-utils/mock-trpc";
import { LeadReportAssistantStore } from "../../../lead-report-assistant-store";
import { OverviewInputProvider } from "../overview-input-provider/overview-input-provider";
import {
  createSectionStore,
  installMutations,
  overviewRoutes,
  type RouteOptions,
} from "./lead-status-overview.routes.fixtures";
import { buildOverviewSection } from "./lead-status-overview.section.fixtures";

export {
  ACTIVITY_ID,
  PREDECESSOR_REPORT_ID,
  PROJECT_ID,
  REPORT_ID,
  SECOND_PROJECT_ID,
} from "./lead-status-overview.section.fixtures";

interface WrapperProps extends RouteOptions {
  readonly children: ReactNode;
  readonly client?: QueryClient;
  readonly inputProvider?: boolean;
}

function OverviewProviders({
  queryClient,
  proxy,
  authorId,
  children,
}: {
  readonly queryClient: QueryClient;
  readonly proxy: ReturnType<typeof createMockTRPC>["proxy"];
  readonly authorId: string;
  readonly children: ReactNode;
}) {
  return (
    <QueryClientProvider client={queryClient}>
      <TRPCProxyContext.Provider value={proxy}>
        <SessionContext.Provider
          value={{
            user: { id: authorId, name: "Test Lead", email: "lead@example.test", role: "lead" },
            organization: null,
            isLoading: false,
            isAuthenticated: true,
          }}
        >
          {children}
        </SessionContext.Provider>
      </TRPCProxyContext.Provider>
    </QueryClientProvider>
  );
}

export function Wrapper({
  children,
  client,
  inputProvider = false,
  ...options
}: WrapperProps): JSX.Element {
  const section = buildOverviewSection(options);
  const sectionStore = createSectionStore(section);
  const { proxy, captured } = createMockTRPC(overviewRoutes(options, section, sectionStore));
  installMutations(captured, sectionStore, options);
  const queryClient =
    client ??
    new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
  const assistantStore = <LeadReportAssistantStore>{children}</LeadReportAssistantStore>;
  return (
    <OverviewProviders queryClient={queryClient} proxy={proxy} authorId={section.authorId}>
      {inputProvider ? (
        <OverviewInputProvider>{assistantStore}</OverviewInputProvider>
      ) : (
        assistantStore
      )}
    </OverviewProviders>
  );
}

// vi.waitFor defaults to 1 s, which heavy renders exceed under suite load.
export const pollUntil = <T,>(check: () => T | Promise<T>): Promise<T> =>
  vi.waitFor(check, { timeout: 5000 });

// The read-only reason stays available to assistive technology without a
// second visible copy beside the single status line.
export function expectReadOnlyReasonWithoutVisibleDuplicate(): void {
  const text = "This report is read-only.";
  const statusLine = screen.getByTestId("lead-report-status-line");
  expect(statusLine).toHaveAttribute("title", text);
  const reason = within(statusLine).getByText(text);
  expect(reason).toHaveClass("sr-only");
  expect(screen.getAllByText(text)).toHaveLength(1);
}

export async function itemPreview(text: string): Promise<HTMLElement> {
  // The overview renders a read-only projection until the editor handle is
  // ready; wait for the ready header so the returned preview is the settled one.
  await screen.findByTestId("overview-save-state");
  // The item text also renders in the details section; poll until the
  // overview preview that owns the row actions exists.
  return pollUntil(() => {
    const preview =
      screen
        .queryAllByText(text)
        .map((element) => element.closest<HTMLElement>("[data-overview-item-preview]"))
        .find((element) => element !== null) ?? null;
    if (!preview) throw new Error(`Expected an item preview for "${text}"`);
    return preview;
  });
}

export async function openMoveMenu(
  text: string,
  destination: "this week" | "next week",
): Promise<HTMLElement> {
  const preview = await itemPreview(text);
  const trigger = within(preview).getByRole("button", {
    name: new RegExp(`^Edit details: ${text}$`),
  });
  await userEvent.click(trigger);
  return within(await screen.findByRole("dialog", { name: "Item" })).findByRole("button", {
    name: `Move to ${destination}`,
  });
}

type EchoSaveDraft = Mock<
  (input: unknown, current: ReportSectionReadModel) => Promise<ReportSectionReadModel>
>;

export function echoSaveDraft(): EchoSaveDraft {
  return vi.fn((input: unknown, current: ReportSectionReadModel) => {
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
}

// A week move on an item without a saved plan applies at once in both
// directions: no editor, one autosave. The 5 s debounce is advanced instead of
// waited out; the confirmation toast carries the same Undo action as every
// other direct move.
interface DirectMoveResult {
  readonly focused: Element | null;
  readonly saved: ReportSectionReadModel["items"];
}

export async function chooseDirectMove(
  text: string,
  destination: "this week" | "next week",
  saveDraft: EchoSaveDraft,
): Promise<DirectMoveResult> {
  const moveItem = await openMoveMenu(text, destination);
  await userEvent.click(moveItem);
  await pollUntil(() => {
    expect(saveDraft).toHaveBeenCalledOnce();
  });
  await pollUntil(() => {
    expect(vi.mocked(toast.success).mock.calls.at(-1)?.[1]).toMatchObject({
      action: { label: "Undo" },
    });
  });
  return {
    focused: document.activeElement,
    saved: (saveDraft.mock.calls[0]?.[0] as { items: ReportSectionReadModel["items"] }).items,
  };
}

// The item title opens the inline text editor; the canonical editor is
// reached through the row's Edit details (pencil) button.
export async function openItemEditor(user: UserEvent, text: string): Promise<void> {
  const preview = await itemPreview(text);
  await user.click(
    within(preview).getByRole("button", {
      name: `Edit details: ${text}`,
    }),
  );
  await screen.findByRole("dialog", { name: "Item" });
}

export async function chooseUpdateProgress(user: UserEvent, text: string): Promise<void> {
  await openItemEditor(user, text);
}

export async function removeUnavailableTesting(user: UserEvent): Promise<void> {
  const form = within(screen.getByRole("form", { name: "Resolve plan" }));
  await user.click(form.getByText("Parent and stages"));
  await user.click(form.getByRole("button", { name: "Testing — no longer assigned: remove" }));
}
