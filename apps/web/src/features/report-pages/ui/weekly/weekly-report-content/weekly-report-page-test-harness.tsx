import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";

import type { AppLocale } from "../../../../../i18n/config";
import { I18nProvider } from "../../../../../i18n/provider";
import {
  SessionContext,
  type SessionState,
  type SessionUser,
} from "../../../../../shared/lib/auth/session-provider";
import { TRPCProxyContext } from "../../../../../shared/lib/trpc/trpc-context";
import {
  type CapturedMutation,
  createMockTRPC,
  type ProcedureDescriptor,
} from "../../../../../test-utils/mock-trpc";
import type { ReportPageControls } from "../../report-page/report-page-controls";
import type { ReportPublication } from "../../report-summary/report-publication";
import type { WeeklyReportData } from "../tests/weekly-report-page-harness";
import type { ReportTitlePage } from "../use-weekly-report-page-effects";
import { WeeklyReportPage } from "../weekly-report-page/weekly-report-page";

export type WeeklyReportPageOptions = Readonly<{
  readonly authorId?: string;
  readonly role?: SessionUser["role"];
  readonly locale?: AppLocale;
  readonly onReportRead?: () => void;
  readonly userId?: string;
  readonly scope?: "product" | "lead";
  readonly exportAction?: ReactNode;
  readonly controls?: ReportPageControls;
  readonly publication?: ReportPublication;
  readonly titlePage?: ReportTitlePage | undefined;
}>;

export type WeeklyReportPageRender = ReturnType<typeof render> & {
  readonly captured: Record<string, CapturedMutation>;
};

const descriptorsFor = (
  data: WeeklyReportData | (() => WeeklyReportData),
): readonly ProcedureDescriptor[] => [
  { path: ["weeklyReport", "get"], query: data },
  { path: ["period", "publish"], mutation: true },
  { path: ["period", "reopen"], mutation: true },
  { path: ["pdfExport", "request"], mutation: true },
  { path: ["pdfExport", "status"], query: null },
  { path: ["review", "dashboard"] },
  { path: ["review", "verdict"], mutation: true },
  { path: ["review", "comment"], mutation: true },
  { path: ["review", "deleteComment"], mutation: true },
  { path: ["review", "acknowledgements"], queryByInput: () => [] },
  { path: ["review", "acknowledge"], mutation: true },
  { path: ["archive", "list"] },
  { path: ["archive", "archiveReport"], mutation: true },
  { path: ["archive", "unarchiveReport"], mutation: true },
  { path: ["reports", "myHistory"] },
  { path: ["reports", "getActive"] },
  { path: ["reports", "compiledHistory"] },
  { path: ["leadForm", "byPeriod"] },
  { path: ["leadForm", "versions"] },
  { path: ["leadForm", "statusOverview"] },
  { path: ["leadForm", "openWork"] },
  { path: ["admin", "snapshot"] },
  { path: ["admin", "listPeriodsByState"] },
  { path: ["admin", "listReopenRequests"] },
  { path: ["admin", "pendingReopenCount"] },
  { path: ["admin", "getSettings"] },
];

const queryClient = (): QueryClient =>
  new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

const sessionStateFor = ({
  role = "head",
  userId = "head-user-id",
}: WeeklyReportPageOptions): SessionState => ({
  user: {
    id: userId,
    name: "Test User",
    email: "test.user@example.com",
    role,
  },
  organization: null,
  isLoading: false,
  isAuthenticated: true,
});

const providersFor = (
  proxy: ReturnType<typeof createMockTRPC>["proxy"],
  client: QueryClient,
  options: WeeklyReportPageOptions,
) => {
  const sessionState = sessionStateFor(options);
  return function wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>
        <SessionContext.Provider value={sessionState}>
          <TRPCProxyContext.Provider value={proxy}>
            {options.locale ? (
              <I18nProvider initialLocale={options.locale}>{children}</I18nProvider>
            ) : (
              children
            )}
          </TRPCProxyContext.Provider>
        </SessionContext.Provider>
      </QueryClientProvider>
    );
  };
};

export function renderWeeklyReportPage(
  data: WeeklyReportData,
  options: WeeklyReportPageOptions = {},
): WeeklyReportPageRender {
  const read = options.onReportRead;
  const query = read
    ? () => {
        read();
        return data;
      }
    : data;
  const { proxy, captured } = createMockTRPC([...descriptorsFor(query)]);
  const renderResult = render(
    <WeeklyReportPage
      authorId={options.authorId}
      scope={options.scope}
      exportAction={options.exportAction}
      controls={options.controls}
      publication={options.publication}
      titlePage={options.titlePage}
    />,
    { wrapper: providersFor(proxy, queryClient(), options) },
  );
  return { ...renderResult, captured };
}

/** Turns the product list from the submitted sections to all of them. */
export async function showAllSections(): Promise<void> {
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: "Show drafts" }));
}
