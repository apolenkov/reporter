// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  type AppSettings,
  MAX_FULL_NAME_LENGTH,
  type OrganizationPublic,
} from "@weeklyreport/shared";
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
    { path: ["auth", "me"] },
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

describe("Identity — full name on a narrow screen", () => {
  it("grows the full name over several lines while the short name stays one line", async () => {
    renderWithLocale("ru", <IdentitySubTab />);

    // A textarea is the multiline control: it shows a long value on several lines.
    const fullName = await screen.findByLabelText("Полное название");
    expect(fullName.tagName).toBe("TEXTAREA");
    // The height grows with the value up to ten lines at every width, so a long
    // full name is visible whole above the md breakpoint as well.
    expect(fullName).toHaveClass("field-sizing-content", "max-h-[10lh]", "md:min-h-9");
    expect(fullName).not.toHaveClass("md:max-h-9");
    expect(fullName).toHaveAttribute("maxlength", String(MAX_FULL_NAME_LENGTH));
    expect(screen.getByLabelText("Короткое название").tagName).toBe("INPUT");
  });

  it("keeps the counter counting the value without the pasted line breaks", async () => {
    renderWithLocale("ru", <IdentitySubTab />);
    const fullName = await screen.findByLabelText("Полное название");

    // The breaks split words, so they leave spaces behind rather than gluing
    // the halves of the name together.
    fireEvent.change(fullName, { target: { value: "Альфа\nБета\r\nВ" } });

    expect(fullName).toHaveValue("Альфа Бета В");
    // Each pasted break leaves one space: the value is twelve characters.
    expect(screen.getByText("12/200")).toBeInTheDocument();
  });

  it("saves the full name on Enter without a line break in the value", async () => {
    const user = userEvent.setup();
    const { updateOrganization } = renderWithLocale("ru", <IdentitySubTab />);
    const fullName = await screen.findByLabelText("Полное название");

    await user.clear(fullName);
    await user.type(fullName, "Департамент разработки{Enter}");

    await waitFor(() => {
      expect(updateOrganization?.calls).toEqual([
        { shortName: "Отдел", fullName: "Департамент разработки" },
      ]);
    });
    expect(fullName).toHaveValue("Департамент разработки");
  });

  it("on Enter names an empty full name at the field instead of saving", async () => {
    const user = userEvent.setup();
    const { updateOrganization } = renderWithLocale("ru", <IdentitySubTab />);
    const fullName = await screen.findByLabelText("Полное название");

    await user.clear(fullName);
    await user.type(fullName, "{Enter}");

    expect(screen.getByRole("alert")).toHaveTextContent("Заполните это поле.");
    expect(updateOrganization?.mutationFn).not.toHaveBeenCalled();
  });
});
