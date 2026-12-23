// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../i18n/provider";

vi.mock("next/navigation", () => ({
  usePathname: () => "/reports/trends",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("../../../shared/lib/auth/session-provider", () => ({
  useOrganizationTimeZone: () => "UTC",
  useSession: () => ({
    user: { id: "u1", role: "head", name: "Руководитель" },
    isLoading: false,
  }),
}));

vi.mock("../../../features/period", () => ({
  HistoryToolbar: () => <div data-testid="history-toolbar" />,
  HistoryPanel: ({ summaryTitle }: { readonly summaryTitle: string }) => (
    <div data-testid="history-panel">{summaryTitle}</div>
  ),
  useHistoryData: () => ({
    entries: [],
    archiveCount: 0,
    streak: 0,
    truncated: false,
    isLoading: false,
    failure: null,
    includeArchive: false,
    setIncludeArchive: vi.fn(),
    isLead: false,
  }),
}));

vi.mock("../../../shared/lib/trpc/trpc-context", () => ({
  useTRPC: () => ({
    reports: {
      latestForViewer: { queryOptions: () => ({ queryKey: ["reports.latestForViewer"] }) },
    },
    analytics: {
      trafficLightHistory: { queryOptions: () => ({ queryKey: ["analytics.history"] }) },
      leadVelocity: { queryOptions: () => ({ queryKey: ["analytics.velocity"] }) },
      periodComparison: { queryOptions: () => ({ queryKey: ["analytics.comparison"] }) },
    },
  }),
}));

vi.mock("@tanstack/react-query", () => ({
  useQuery: () => ({
    data: undefined,
    isLoading: false,
    isError: false,
    isFetching: false,
    refetch: vi.fn(),
  }),
}));

vi.mock("../../../shared/hooks/query/use-query-error-handler", () => ({
  useQueryErrorHandler: vi.fn(),
}));

import ReportsLatestPage from "./latest/page";
import { ReportsPageClient as ReportsPage } from "./reports-page-client";
import { TrendsPageClient as TrendsPage } from "./trends/trends-page-client";

describe("Reports routes Russian locale", () => {
  it("renders /reports, /reports/latest, and /reports/trends in Russian", () => {
    render(
      <I18nProvider initialLocale="ru">
        <ReportsPage />
        <ReportsLatestPage />
        <TrendsPage />
      </I18nProvider>,
    );

    expect(screen.getByRole("heading", { level: 1, name: "История" })).toBeInTheDocument();
    expect(screen.getByText("История сводных отчётов группы.")).toBeInTheDocument();
    expect(screen.getByText("Сводка по истории портфеля")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Сводного отчёта пока нет" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Динамика" })).toBeInTheDocument();
    expect(screen.getByText("История статусов")).toBeInTheDocument();
    expect(screen.getByText("Отправки лидов")).toBeInTheDocument();
    expect(screen.getByText("Сравнение периодов")).toBeInTheDocument();
  });
});
