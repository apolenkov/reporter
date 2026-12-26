// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/head/admin",
  useSearchParams: () => new URLSearchParams(),
}));

import { ReportsPageClient } from "../../../../app/(app)/reports/reports-page-client";
import { TrendsPageClient } from "../../../../app/(app)/reports/trends/trends-page-client";
import { SessionContext, type SessionState } from "../../../../shared/lib/auth/session-provider";
import type { TRPCProxy } from "../../../../shared/lib/trpc/trpc";
import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { ADMIN_TABS } from "../../../admin/model/admin-tab-dependencies";
import { AdminPanel } from "../../../admin/ui/activities-table/admin-panel";
import { DashboardPage } from "../../../dashboard/ui/dashboard-page";
import { HeadReportShell } from "../../../report-pages/ui/head/head-report-shell";
import { LeadForm } from "../../../report-pages/ui/lead/shell/lead-form-unfinished-save/lead-form";
import { LeadReportAssistantStore } from "../../../report-pages/ui/lead-report-assistant-store";
import { REPORT_ID } from "../../../report-pages/ui/weekly/tests/weekly-report-page-harness";
import { ViewerReportShell } from "../viewer-report-shell";
import { link, missing, node, SESSION } from "./screens-lost-connection.test-support";

const LEAD: SessionState = {
  ...SESSION,
  user: { id: "lead-1", name: "Lead", email: "lead@example.com", role: "lead" },
};

function leadForm(mode: "edit" | "overview") {
  return (
    <LeadReportAssistantStore>
      <LeadForm mode={mode} />
    </LeadReportAssistantStore>
  );
}

const SCREENS: readonly (readonly [string, ReactNode, SessionState?])[] = [
  ["lead form overview", leadForm("overview"), LEAD],
  ["lead form edit", leadForm("edit"), LEAD],
  ["history of a head", <ReportsPageClient key="h" />],
  ["history of a lead", <ReportsPageClient key="hl" />, LEAD],
  ["head report", <HeadReportShell key="hr" reportId={REPORT_ID} mode="form" />],
  ["viewer report", <ViewerReportShell key="vr" reportId={REPORT_ID} mode="form" />],
  ["head slides", <HeadReportShell key="hs" reportId={REPORT_ID} mode="slides" />],
  ["viewer slides", <ViewerReportShell key="vs" reportId={REPORT_ID} mode="slides" />],
  ["dashboard", <DashboardPage key="d" />],
  ["trends", <TrendsPageClient key="t" />],
  ...ADMIN_TABS.map((tab) => [`admin ${tab}`, <AdminPanel key={tab} activeTab={tab} />] as const),
];

const FAILURE = /could not|couldn.t|unavailable|failed to|not refreshed|did not load/i;

function messages(): string[] {
  const blocks = [
    ...document.querySelectorAll(
      "[data-testid='stale-data-notice'], [data-testid='stale-data-line'], [role='alert']",
    ),
  ];
  const loose = [...document.querySelectorAll("body *")].filter(
    (element) =>
      !blocks.some((block) => block.contains(element)) &&
      [...element.childNodes].some(
        (child) => child.nodeType === Node.TEXT_NODE && FAILURE.test(child.textContent ?? ""),
      ),
  );
  return [...blocks, ...loose].map((element) => element.textContent);
}

function renderScreen(ui: ReactNode, session: SessionState): QueryClient {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 60_000 }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <SessionContext.Provider value={session}>
        <TRPCProxyContext.Provider value={node([]) as TRPCProxy}>{ui}</TRPCProxyContext.Provider>
      </SessionContext.Provider>
    </QueryClientProvider>,
  );
  return client;
}

// Query results reach the components one macrotask later.
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 20)));

async function refetchAll(client: QueryClient, offline: boolean) {
  link.offline = offline;
  await act(async () => {
    await client.refetchQueries({ type: "active" });
  });
  await settle();
}

describe("the lead form keeps what a person has typed", () => {
  it("through a lost connection and the retry", async () => {
    link.offline = false;
    const client = renderScreen(leadForm("edit"), LEAD);
    fireEvent.click(await screen.findByRole("button", { name: "+ Add risk" }));
    // The risk is typed in a dialog; its first field is enough.
    const [field] = await screen.findAllByRole("textbox");
    if (!field) throw new Error("no field to type in");
    fireEvent.change(field, { target: { value: "Half-typed thought" } });

    await refetchAll(client, true);
    expect(screen.getAllByRole("textbox")[0]).toBe(field);
    expect(field).toHaveValue("Half-typed thought");

    link.offline = false;
    // The page notice stands behind the open dialog.
    fireEvent.click(
      within(screen.getByTestId("stale-data-notice")).getByRole("button", {
        name: "Retry",
        hidden: true,
      }),
    );
    await waitFor(() => {
      expect(screen.queryByTestId("stale-data-notice")).not.toBeInTheDocument();
    });
    expect(screen.getAllByRole("textbox")[0]).toBe(field);
    expect(field).toHaveValue("Half-typed thought");
  });
});

describe("every main screen says a lost connection once", () => {
  const screens = SCREENS.map(([name, ui, session = SESSION]) => [name, ui, session] as const);

  it.each(screens)("%s", async (_name, ui, session) => {
    link.offline = false;
    missing.clear();
    const client = renderScreen(ui, session);
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    // The slide deck is a separate chunk: let it arrive.
    await act(() => new Promise((resolve) => setTimeout(resolve, 300)));
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    expect([...missing]).toEqual([]);
    await refetchAll(client, true);
    expect(messages()).toEqual([expect.stringContaining("Could not refresh")]);
  });
});
