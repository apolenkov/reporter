// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { AppSettings } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { AppLocale } from "../../../../../i18n/config";
import { I18nProvider } from "../../../../../i18n/provider";
import { TRPCProxyContext } from "../../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../../test-utils/mock-trpc";
import { PeriodsSubTab } from "../../settings-periods-fields-base/settings-periods-sub-tab";
import { PeriodsTab } from "../periods-tab";
import { openRow, publishedFresh } from "../periods-tab.test-harness";
import { HistoryPanel } from "../report-history-panel";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({
    back: () => undefined,
    forward: () => undefined,
    refresh: () => undefined,
    replace: () => undefined,
    push: () => undefined,
    prefetch: () => undefined,
  }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const SETTINGS: AppSettings = {
  autoCreatePeriods: true,
  defaultDeadlineDays: 5,
  periodLengthDays: 7,
  workingDays: "mon-fri",
  gracePeriodHours: 24,
  allowLateSubmissions: true,
  autoPublishAfterDeadline: true,
  autoArchiveWeeksAfterPublish: 4,
  deadlineTime: "18:00",
  allowReopenAfterPublish: true,
  reopenWindowHours: 72,
  unifiedActivityView: false,
  defaultTimezone: "Europe/Moscow",
  defaultReminderAudience: "lead-with-draft",
  notificationFromEmail: null,
  notifyLeadOnReturnedSection: false,
};

function renderWithLocale(locale: AppLocale, node: ReactNode) {
  const { proxy } = createMockTRPC([
    {
      path: ["admin", "listPeriodsByState"],
      query: () => ({ periods: [openRow, publishedFresh], nextCursor: null }),
    },
    { path: ["admin", "updateSettings"], mutation: true },
    { path: ["admin", "archivePeriod"], mutation: true },
    { path: ["admin", "unarchivePeriod"], mutation: true },
    { path: ["admin", "createPeriodManual"], mutation: true },
    { path: ["admin", "updatePeriodManual"], mutation: true },
    { path: ["admin", "deleteReport"], mutation: true },
    { path: ["period", "publish"], mutation: true },
    { path: ["period", "reopen"], mutation: true },
    { path: ["review", "dashboard"] },
    { path: ["archive", "list"] },
    { path: ["reports", "getActive"] },
    { path: ["leadForm", "byPeriod"] },
    { path: ["leadForm", "statusOverview"] },
    { path: ["leadForm", "openWork"] },
    { path: ["admin", "snapshot"] },
    { path: ["admin", "getSettings"] },
    { path: ["admin", "getOrganization"] },
    { path: ["org", "getPublic"] },
  ]);
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <I18nProvider initialLocale={locale}>
      <QueryClientProvider client={qc}>
        <TRPCProxyContext.Provider value={proxy}>{node}</TRPCProxyContext.Provider>
      </QueryClientProvider>
    </I18nProvider>,
  );
}

afterEach(() => {
  cleanup();
});

describe("Period admin screens — Russian locale", () => {
  it("renders PeriodsTab headings, badges, and buttons in Russian", async () => {
    renderWithLocale("ru", <PeriodsTab timeZone="Europe/Moscow" />);

    expect(await screen.findByTestId(`periods-active-row-${openRow.id}`)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Периоды" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Добавить период" })).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Поиск периодов…")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Активные" })).toBeInTheDocument();
    expect(screen.getByTestId("state-badge-open")).toHaveTextContent("открыт");
    expect(screen.getByTestId("state-badge-published")).toHaveTextContent("опубликован");
  });

  it("distinguishes a missing search match from an empty period list in Russian", async () => {
    renderWithLocale("ru", <PeriodsTab timeZone="Europe/Moscow" />);
    await screen.findByTestId(`periods-active-row-${openRow.id}`);
    await userEvent.setup().type(screen.getByTestId("periods-search"), "нет совпадений");
    expect(screen.getByText("По запросу не найдено активных периодов.")).toBeVisible();
    expect(screen.getByText("Активных: 0")).toBeVisible();
  });

  it("uses a distinct Russian verb in the archive confirmation", async () => {
    const user = userEvent.setup();
    renderWithLocale("ru", <PeriodsTab timeZone="Europe/Moscow" />);

    await screen.findByTestId(`periods-active-row-${publishedFresh.id}`);
    await user.click(screen.getByTestId(`action-menu-trigger-${publishedFresh.id}`));
    await user.click(await screen.findByTestId(`action-archive-${publishedFresh.id}`));

    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByRole("button", { name: "Архивировать" })).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "В архив" })).not.toBeInTheDocument();
  });

  it("renders HistoryPanel empty state and PeriodsSubTab in Russian", () => {
    const historyView = renderWithLocale(
      "ru",
      <HistoryPanel
        entries={[]}
        streak={0}
        includeArchive={true}
        isLoading={false}
        failure={null}
        summaryTitle="Сводка"
        isLead={false}
        truncated={false}
      />,
    );
    expect(screen.getByText("Истории отчётов пока нет.")).toBeInTheDocument();
    historyView.unmount();

    renderWithLocale("ru", <PeriodsSubTab serverSettings={SETTINGS} />);
    expect(screen.getByLabelText("Длительность периода (дней)")).toBeInTheDocument();
    expect(screen.getByText("Рабочие дни")).toBeInTheDocument();
    expect(screen.getByText("срока + льготного окна")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Сохранить политику периодов" })).toBeInTheDocument();
  });
});
