// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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
  notifyLeadOnReturnedSection: false,
};

function renderWithLocale(locale: AppLocale, node: ReactNode) {
  const { proxy, captured } = createMockTRPC([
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

  const view = render(
    <I18nProvider initialLocale={locale}>
      <QueryClientProvider client={qc}>
        <TRPCProxyContext.Provider value={proxy}>{node}</TRPCProxyContext.Provider>
      </QueryClientProvider>
    </I18nProvider>,
  );
  return { ...view, updateOrganization: captured["admin.updateOrganization"] };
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

  it.each(["Короткое название", "Полное название"])(
    "names an empty %s at the field on Save and focuses it",
    async (label) => {
      const user = userEvent.setup();
      const { updateOrganization } = renderWithLocale("ru", <IdentitySubTab />);
      const field = await screen.findByLabelText(label);
      await user.clear(field);
      const save = screen.getByRole("button", { name: "Сохранить название организации" });
      expect(save).toBeEnabled();

      await user.click(save);

      expect(screen.getByRole("alert")).toHaveTextContent("Заполните это поле.");
      expect(field).toBeRequired();
      expect(field).toHaveAttribute("aria-invalid", "true");
      expect(field).toHaveFocus();
      expect(updateOrganization?.mutationFn).not.toHaveBeenCalled();
    },
  );

  it("renders Notifications settings in Russian and English", () => {
    const ruView = renderWithLocale("ru", <NotificationsSubTab serverSettings={SETTINGS} />);
    expect(screen.getByLabelText("Адрес отправителя (From)")).toBeInTheDocument();
    expect(screen.getByText("Письмо лиду, когда раздел вернули")).toBeInTheDocument();
    expect(
      screen.getByText("Лид получит одно письмо с периодом, причиной возврата и ссылкой на отчёт."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("switch", { name: "Письмо лиду, когда раздел вернули" }),
    ).not.toBeChecked();
    expect(
      screen.getByRole("button", { name: "Сохранить настройки уведомлений" }),
    ).toBeInTheDocument();
    ruView.unmount();

    renderWithLocale("en", <NotificationsSubTab serverSettings={SETTINGS} />);
    expect(screen.getByLabelText("Notification from-email")).toBeInTheDocument();
    expect(screen.getByText("Email the reporter when a section is returned")).toBeInTheDocument();
    expect(
      screen.getByText(
        "The reporter gets one email with the period, the reason and a report link.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("switch", { name: "Email the reporter when a section is returned" }),
    ).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Save Notification Settings" })).toBeInTheDocument();
  });

  it("reports the returned-section switch as an unsaved change", async () => {
    const onDirtyChange = vi.fn();
    renderWithLocale(
      "ru",
      <NotificationsSubTab serverSettings={SETTINGS} onDirtyChange={onDirtyChange} />,
    );
    fireEvent.click(screen.getByRole("switch", { name: "Письмо лиду, когда раздел вернули" }));
    await waitFor(() => {
      expect(onDirtyChange).toHaveBeenLastCalledWith(true);
    });
  });
});
