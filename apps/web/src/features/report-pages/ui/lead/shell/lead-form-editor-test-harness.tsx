import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReportSectionReadModel, UserSession } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import type { JSX } from "react";

import { SessionContext, SessionProvider } from "../../../../../shared/lib/auth/session-provider";
import { TRPCProxyContext } from "../../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../../test-utils/mock-trpc";
import { LeadReportAssistantStore } from "../../lead-report-assistant-store";

export const SECTION_ID = "11111111-1111-4111-8111-111111111111";
export const REPORT_ID = "22222222-2222-4222-8222-222222222222";
export const AUTHOR_ID = "33333333-3333-4333-8333-333333333333";
export const PROJECT_ID = "44444444-4444-4444-8444-444444444444";
const STAGE_ID = "55555555-5555-4555-8555-555555555555";

interface TestHarnessSection {
  reportSectionId: string;
  reportId: string;
  authorId: string;
  authorName: string;
  authorRole: "lead";
  version: number;
  status: "draft" | "submitted";
  submittedAt: Date | null;
  late: boolean;
  reviews: never[];
  referencedProjects: never[];
  projects: {
    projectId: string;
    projectName: string;
    ownerGroupId: null;
    trafficLight: "green";
    ownedStages: { stageId: string; stageName: string; sortOrder: number }[];
    stageSet: { stageId: string; stageName: string; sortOrder: number }[];
  }[];
  items: never[];
  risks: never[];
  decisions: never[];
  priorities: never[];
  activities: never[];
}

function testProject(): TestHarnessSection["projects"][number] {
  return {
    projectId: PROJECT_ID,
    projectName: "Test Product",
    ownerGroupId: null,
    trafficLight: "green" as const,
    ownedStages: [{ stageId: STAGE_ID, stageName: "Development", sortOrder: 1 }],
    stageSet: [{ stageId: STAGE_ID, stageName: "Development", sortOrder: 1 }],
  };
}

export function makeSection(
  version = 1,
  status: "draft" | "submitted" = "draft",
): TestHarnessSection {
  return {
    reportSectionId: SECTION_ID,
    reportId: REPORT_ID,
    authorId: AUTHOR_ID,
    authorName: "Test Lead",
    authorRole: "lead" as const,
    version,
    status,
    submittedAt: status === "submitted" ? new Date() : null,
    late: false,
    reviews: [],
    referencedProjects: [],
    projects: [testProject()],
    items: [],
    risks: [],
    decisions: [],
    priorities: [],
    activities: [],
  };
}

interface WrapperOptions {
  client?: QueryClient;
  viewer?: { current: UserSession };
  section?: () => ReportSectionReadModel;
}

const ACTIVE_REPORT = {
  reportId: REPORT_ID,
  reportSectionId: SECTION_ID,
  authorName: "Test Lead",
  authorRole: "lead" as const,
};

function editorProcedures(options: WrapperOptions): Parameters<typeof createMockTRPC>[0] {
  return [
    { path: ["auth", "me"], query: () => options.viewer?.current ?? null },
    { path: ["reports", "getActive"], query: ACTIVE_REPORT },
    { path: ["reports", "myHistory"], query: { items: [] } },
    { path: ["leadForm", "retainedIncompleteRecords"] },
    { path: ["leadForm", "statusOverview"] },
    {
      path: ["leadForm", "byPeriod"],
      query: () => ({
        section: options.section?.() ?? makeSection(),
        readOnly: false,
        canRequestReopen: false,
        publishedLineage: { itemStableIds: [], decisionStableIds: [] },
      }),
    },
    { path: ["leadForm", "viewSettings"], query: { unifiedActivityView: false } },
    { path: ["leadForm", "assistant"], mutation: true },
    { path: ["leadForm", "crossAuthors"], query: [] },
    { path: ["leadForm", "crossAuthorContent"], query: [] },
  ];
}

function HarnessSession({
  signedInViewer,
  children,
}: {
  readonly signedInViewer: boolean;
  readonly children: ReactNode;
}) {
  const store = <LeadReportAssistantStore>{children}</LeadReportAssistantStore>;
  if (signedInViewer) return <SessionProvider>{store}</SessionProvider>;
  return (
    <SessionContext.Provider
      value={{
        user: {
          id: AUTHOR_ID,
          name: "Test Lead",
          email: "lead@example.com",
          role: "lead",
        },
        organization: null,
        isLoading: false,
        isAuthenticated: true,
      }}
    >
      {store}
    </SessionContext.Provider>
  );
}

export function buildWrapper(
  options: WrapperOptions = {},
): (props: { readonly children: ReactNode }) => JSX.Element {
  const { proxy } = createMockTRPC(editorProcedures(options));
  const queryClient =
    options.client ??
    new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
  return ({ children }) => (
    <QueryClientProvider client={queryClient}>
      <TRPCProxyContext.Provider value={proxy}>
        <HarnessSession signedInViewer={options.viewer !== undefined}>{children}</HarnessSession>
      </TRPCProxyContext.Provider>
    </QueryClientProvider>
  );
}
