// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import type { AppSettings, OrganizationPublic } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { AppLocale } from "../../../../i18n/config";
import { I18nProvider } from "../../../../i18n/provider";
import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import { IdentitySubTab } from "./settings-identity-sub-tab";
import { NotificationsSubTab } from "./settings-notifications-sub-tab";

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

const ORG: OrganizationPublic = {
  shortName: "Отдел",
  fullName: "Программный отдел",
};

const SETTINGS: AppSettings = {
  autoCreatePeriods: false,
  defaultDeadlineDays: 5,
  periodLengthDays: 7,
  workingDays: "mon-fri",
  gracePeriodHours: 24,
  allowLateSubmissions: true,
  autoPublishAfterDeadline: false,
  autoArchiveWeeksAfterPublish: 0,
  deadlineTime: "18:00",
  allowReopenAfterPublish: true,
  reopenWindowHours: 72,
  unifiedActivityView: false,
  defaultTimezone: "Europe/Moscow",
  defaultReminderAudience: "lead-with-draft",
  notificationFromEmail: "reports@example.com",
};

function renderWithLocale(locale: AppLocale, node: ReactNode) {
  const { proxy } = createMockTRPC([
    { path: ["admin", "getOrganization"], query: ORG },
    { path: ["admin", "updateOrganization"], mutation: true },
    { path: ["admin", "updateSettings"], mutation: true },
    { path: ["admin", "getSettings"] },
    { path: ["admin", "snapshot"] },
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

describe("Organization settings — Russian screen", () => {
  it("renders Organization identity fields in Russian", async () => {
    renderWithLocale("ru", <IdentitySubTab />);

    expect(await screen.findByLabelText("Короткое название")).toBeInTheDocument();
    expect(screen.getByLabelText("Полное название")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Сохранить название организации" }),
    ).toBeInTheDocument();
  });

  it("renders Notifications settings in Russian and English", () => {
    const ruView = renderWithLocale("ru", <NotificationsSubTab serverSettings={SETTINGS} />);
    expect(screen.getByLabelText("Адрес отправителя (From)")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Сохранить настройки уведомлений" }),
    ).toBeInTheDocument();
    ruView.unmount();

    renderWithLocale("en", <NotificationsSubTab serverSettings={SETTINGS} />);
    expect(screen.getByLabelText("Notification from-email")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save Notification Settings" })).toBeInTheDocument();
  });
});
