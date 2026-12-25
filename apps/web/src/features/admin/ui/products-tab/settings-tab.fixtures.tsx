import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { AppSettings } from "@weeklyreport/shared";
import type { ReactNode } from "react";

import type { TRPCProxy } from "../../../../shared/lib/trpc/trpc";
import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import type { CapturedMutation } from "../../../../test-utils/mock-trpc";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import { SettingsTab } from "./settings-tab";

// Org data returned by admin.getOrganization.
export const ORG_DATA = {
  id: "singleton",
  shortName: "Demo",
  fullName: "Example Software Department",
  createdAt: new Date("2026-05-10T00:00:00Z"),
  updatedAt: new Date("2026-05-10T00:00:00Z"),
};

export function buildProxy(): { proxy: TRPCProxy; captured: Record<string, CapturedMutation> } {
  return createMockTRPC([
    { path: ["admin", "getOrganization"], query: ORG_DATA },
    { path: ["admin", "updateOrganization"], mutation: true },
    { path: ["admin", "updateSettings"], mutation: true },
    { path: ["admin", "snapshot"] },
    { path: ["admin", "getSettings"] },
    { path: ["auth", "me"] },
    { path: ["org", "getPublic"] },
    { path: ["weeklyReport", "get"] },
  ]);
}

// Top-level so its PascalCase name obeys the naming rule; the per-call
// QueryClient arrives as a prop.
function SettingsProviders({
  qc,
  children,
}: {
  readonly qc: QueryClient;
  readonly children: ReactNode;
}) {
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

export function renderSettings(
  proxy: ReturnType<typeof buildProxy>["proxy"],
  settingsOverride?: Partial<AppSettings>,
): { qc: QueryClient; rerender: () => void } {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });

  const renderView = () => (
    <SettingsProviders qc={qc}>
      <TRPCProxyContext.Provider value={proxy}>
        <SettingsTab settings={{ ...baseSettings, ...settingsOverride }} />
      </TRPCProxyContext.Provider>
    </SettingsProviders>
  );
  const view = render(renderView());

  return {
    qc,
    rerender: () => {
      view.rerender(renderView());
    },
  };
}

// Defaults mirror SQL defaults so Periods / Reminders / Notifications
// render with realistic initial state.
export const baseSettings: AppSettings = {
  autoCreatePeriods: false,
  defaultDeadlineDays: 5,
  periodLengthDays: 7,
  workingDays: "mon-fri",
  gracePeriodHours: 24,
  allowLateSubmissions: true,
  autoPublishAfterDeadline: false,
  autoArchiveWeeksAfterPublish: 0,
  // Period-cycle defaults — mirror SQL.
  deadlineTime: "18:00",
  allowReopenAfterPublish: true,
  reopenWindowHours: 72,
  unifiedActivityView: false,
  defaultTimezone: "Europe/Moscow",
  defaultReminderAudience: "lead-with-draft",
  notificationFromEmail: null,
  notifyLeadOnReturnedSection: false,
};
