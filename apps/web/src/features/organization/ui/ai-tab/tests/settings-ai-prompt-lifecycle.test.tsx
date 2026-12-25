import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TRPCClientError } from "@trpc/client";
import type { AiPromptBundleRead, AiPromptContents } from "@weeklyreport/shared";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LOCALE_COOKIE } from "../../../../../i18n/config";
import { TRPCProxyContext } from "../../../../../shared/lib/trpc/trpc-context";
import { expectDefined } from "../../../../../test-utils/expect-defined";
import { createMockTRPC } from "../../../../../test-utils/mock-trpc";
import { SettingsAiPromptLifecycle } from "../../ai-feature-prompts/settings-ai-prompt-lifecycle";

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const CASES = [
  {
    action: "activate",
    lifecycle: "validated",
    label: "Activate",
    refusal: "AI prompt activation is stale or unavailable.",
  },
  {
    action: "restore",
    lifecycle: "superseded",
    label: "Restore",
    refusal: "AI prompt restore is stale or unavailable.",
  },
  {
    action: "discard",
    lifecycle: "draft",
    label: "Discard",
    refusal: "AI prompt attempt could not be discarded.",
  },
] as const;

function renderLifecycle({ action, lifecycle }: (typeof CASES)[number]) {
  const { proxy, captured } = createMockTRPC([
    { path: ["admin", "aiPrompts", "list"] },
    { path: ["admin", "aiPrompts", "draft"], mutation: true },
    { path: ["admin", "aiPrompts", "activate"], mutation: true },
    { path: ["admin", "aiPrompts", "restore"], mutation: true },
    { path: ["admin", "aiPrompts", "discard"], mutation: true },
  ]);
  const selected = { id: "revision", lifecycle, servingStatus: "current" } as AiPromptBundleRead;
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TRPCProxyContext.Provider value={proxy}>
        <SettingsAiPromptLifecycle
          featureKey="lead-report-assistant"
          selected={selected}
          base={null}
          selectedInstructions={{} as AiPromptContents}
          dirty={false}
          active={null}
          onSelectionChange={vi.fn()}
          onDirtyChange={vi.fn()}
          onRefresh={() => Promise.resolve()}
        >
          {() => null}
        </SettingsAiPromptLifecycle>
      </TRPCProxyContext.Provider>
    </QueryClientProvider>,
  );
  return expectDefined(captured[`admin.aiPrompts.${action}`]);
}

describe.each(CASES)("a refused $action", (testCase) => {
  const { label, refusal } = testCase;

  beforeEach(() => {
    vi.clearAllMocks();
    // The unavailable notice is read outside the provider, from the cookie.
    document.cookie = `${LOCALE_COOKIE}=en`;
  });

  async function confirm(error: Error) {
    const user = userEvent.setup();
    const mutation = renderLifecycle(testCase);
    mutation.mutationFn.mockRejectedValueOnce(error);
    mutation.mutationFn.mockResolvedValueOnce({});
    await user.click(screen.getByRole("button", { name: label }));
    const dialog = screen.getByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: label }));
    const alert = await within(dialog).findByRole("alert");
    return { user, mutation, dialog, alert };
  }

  it("keeps the reason in the window and sends again on Retry", async () => {
    const { user, mutation, dialog, alert } = await confirm(new Error("Refused"));

    expect(alert).toHaveTextContent(refusal);
    expect(toast.error).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Retry" }));

    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
    expect(mutation.calls).toHaveLength(2);
  });

  it("forgets the reason once the window is cancelled", async () => {
    const { user, dialog } = await confirm(new Error("Refused"));

    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: label }));

    expect(within(screen.getByRole("alertdialog")).queryByRole("alert")).not.toBeInTheDocument();
  });

  it("says the server is unavailable after a 503 page", async () => {
    // A proxy answers 503 with HTML, which the client cannot parse.
    const unavailable = new TRPCClientError("Unexpected token '<'", {
      cause: new SyntaxError("Unexpected token '<'"),
    });
    const { alert } = await confirm(unavailable);

    expect(alert).toHaveTextContent(`${refusal} The server is temporarily unavailable`);
  });
});
