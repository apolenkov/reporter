// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, waitForElementToBeRemoved } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type JSX, useEffect, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SessionContext, type SessionState } from "../../../../../shared/lib/auth/session-provider";
import { TRPCProxyContext } from "../../../../../shared/lib/trpc/trpc-context";
import { expectDefined } from "../../../../../test-utils/expect-defined.js";
import { createMockTRPC } from "../../../../../test-utils/mock-trpc";
import { KeyboardCommandsProvider } from "../../../../keyboard-commands";
import { makeWeeklyReportData, REPORT_ID } from "../tests/weekly-report-page-harness";
import { WeeklyReportPage } from "../weekly-report-page/weekly-report-page";

const AUTHOR_ID_B = "11111111-1111-4111-8111-bbbbbbbbbbbb";

// The router of the test: a push re-renders the page with the new address.
const router = vi.hoisted((): { open: (href: string) => void } => ({ open: () => undefined }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: (href: string) => {
      router.open(href);
    },
    replace: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/head/report/11111111-1111-4111-8111-111111111111",
}));

const SESSION: SessionState = {
  user: { id: "head-user-id", name: "Head", email: "head@example.com", role: "head" },
  organization: null,
  isLoading: false,
  isAuthenticated: true,
};

function Screen(): JSX.Element {
  const [address, setAddress] = useState(() => new URLSearchParams());
  useEffect(() => {
    router.open = (href) => {
      setAddress(new URL(href, "https://app.test").searchParams);
    };
  }, []);
  return (
    <KeyboardCommandsProvider>
      <WeeklyReportPage
        reportId={REPORT_ID}
        authorId={address.get("authorId") ?? undefined}
        scope={address.get("scope") === "lead" ? "lead" : "product"}
      />
    </KeyboardCommandsProvider>
  );
}

// Alice has submitted product records; Boris has only what the case gives him.
function reportWithBoris(
  status: "draft" | "submitted",
  activities: readonly object[],
  isAlone: boolean,
) {
  const data = makeWeeklyReportData("open");
  const boris = {
    ...data.leadSections[0],
    reportSectionId: "22222222-2222-4222-8222-bbbbbbbbbbb2",
    authorId: AUTHOR_ID_B,
    authorName: "Boris",
    status,
    submittedAt: status === "draft" ? null : new Date("2026-04-14T09:00:00Z"),
    projects: [],
    items: [],
    activities,
  };
  // The palette reads an active report only, as the server marks it.
  const others = isAlone ? [] : data.leadSections;
  return { ...data, status: "active", leadSections: [...others, boris] };
}

async function jumpToBoris(
  status: "draft" | "submitted",
  activities: readonly object[],
  isAlone = false,
): Promise<HTMLElement> {
  const { proxy } = createMockTRPC([
    { path: ["weeklyReport", "get"], query: reportWithBoris(status, activities, isAlone) },
    { path: ["reports", "getActive"], query: null },
    { path: ["reports", "myHistory"], query: { items: [] } },
    { path: ["reports", "compiledHistory"], query: { entries: [] } },
    { path: ["review", "acknowledgements"], queryByInput: () => [] },
    { path: ["review", "acknowledge"], mutation: true },
    { path: ["review", "verdict"], mutation: true },
    { path: ["review", "comment"], mutation: true },
    { path: ["review", "deleteComment"], mutation: true },
    { path: ["period", "publish"], mutation: true },
    { path: ["period", "reopen"], mutation: true },
    { path: ["archive", "archiveReport"], mutation: true },
    { path: ["archive", "unarchiveReport"], mutation: true },
    { path: ["pdfExport", "request"], mutation: true },
    { path: ["pdfExport", "status"], query: null },
  ]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={client}>
      <SessionContext.Provider value={SESSION}>
        <TRPCProxyContext.Provider value={proxy}>
          <Screen />
        </TRPCProxyContext.Provider>
      </SessionContext.Provider>
    </QueryClientProvider>,
  );
  await waitForElementToBeRemoved(() => screen.queryByTestId("weekly-report-skeleton"));
  expect(document.getElementById(`report-lead-${AUTHOR_ID_B}`)).toBeNull();

  await user.keyboard("{Control>}k{/Control}");
  await user.type(await screen.findByRole("combobox"), "Boris");
  await user.click(await screen.findByRole("option", { name: "Boris" }));

  return waitFor(() => {
    const section = expectDefined(document.getElementById(`report-lead-${AUTHOR_ID_B}`));
    expect(section).toHaveFocus();
    return section;
  });
}

describe("a quick jump to a reporter", () => {
  beforeEach(() => {
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal("matchMedia", vi.fn().mockReturnValue({ matches: false }));
  });

  it("focuses the section of a reporter with activities only", async () => {
    const section = await jumpToBoris("submitted", [
      {
        activityId: "44444444-4444-4444-8444-444444444444",
        activityName: "Duty",
        status: "green",
        note: "Waiting for access",
        linkedProducts: [],
      },
    ]);

    expect(section).toHaveTextContent("Waiting for access");
  });

  it("shows an empty draft the submitted-only view kept off the page", async () => {
    const section = await jumpToBoris("draft", []);

    expect(section).toHaveTextContent("No updates");
  });

  it("reaches an empty draft in a report nobody has filled", async () => {
    const section = await jumpToBoris("draft", [], true);

    expect(section).toHaveTextContent("No updates");
  });
});
