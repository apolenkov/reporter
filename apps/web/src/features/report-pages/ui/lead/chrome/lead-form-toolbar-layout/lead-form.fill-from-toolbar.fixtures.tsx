import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import type { JSX } from "react";

import { SessionContext } from "../../../../../../shared/lib/auth/session-provider";
import { TRPCProxyContext } from "../../../../../../shared/lib/trpc/trpc-context";
import type { CapturedMutation } from "../../../../../../test-utils/mock-trpc";
import { createMockTRPC } from "../../../../../../test-utils/mock-trpc";
import { LeadReportAssistantStore } from "../../../lead-report-assistant-store";

export const SECTION_ID = "11111111-1111-4111-8111-111111111111";

export const REPORT_ID = "33333333-3333-4333-8333-333333333333";

const PROJECT_ID = "22222222-2222-4222-8222-222222222222";

const AUTHOR_ID = "44444444-4444-4444-8444-444444444444";

interface FillFromToolbarSection {
  reportSectionId: string;
  reportId: string;
  authorId: string;
  authorName: string;
  authorRole: "lead";
  version: number;
  status: "draft" | "submitted";
  submittedAt: null;
  referencedProjects: never[];
  projects: {
    projectId: string;
    projectName: string;
    trafficLight: "green";
    ownedStages: { stageId: string; stageName: string; sortOrder: number }[];
    stageSet: { stageId: string; stageName: string; sortOrder: number }[];
  }[];
  items: {
    id: string;
    stableId: string;
    projectId: string;
    type: "current";
    text: string;
    stageNames: string[];
    tag: string;
    workflowStatus: "in_progress";
    carriedOver: boolean;
  }[];
  risks: never[];
  decisions: {
    id: string;
    stableId: string;
    productId: string;
    text: string;
    stageNames: string[];
    owner: string;
    impact: string;
  }[];
  priorities: { id: string; rank: number; text: string }[];
  activities: never[];
  reviews: never[];
}

function testProject(): FillFromToolbarSection["projects"][number] {
  // Owned stage so the SDLC pipeline renders an editable chip for dirty tests.
  const stage = () => ({
    stageId: "88888888-8888-4888-8888-888888888888",
    stageName: "Development",
    sortOrder: 3,
  });
  return {
    projectId: PROJECT_ID,
    projectName: "Test Product",
    trafficLight: "green" as const,
    ownedStages: [stage()],
    stageSet: [stage()],
  };
}

function testItem(): FillFromToolbarSection["items"][number] {
  return {
    id: "55555555-5555-4555-8555-555555555555",
    stableId: "5a5a5a5a-5a5a-4a5a-8a5a-5a5a5a5a5a5a",
    projectId: PROJECT_ID,
    type: "current" as const,
    text: "Existing item",
    stageNames: ["Development"],
    tag: "tag",
    workflowStatus: "in_progress" as const,
    carriedOver: false,
  };
}

function testDecision(): FillFromToolbarSection["decisions"][number] {
  return {
    id: "66666666-6666-4666-8666-666666666666",
    stableId: "6a6a6a6a-6a6a-4a6a-8a6a-6a6a6a6a6a6a",
    productId: PROJECT_ID,
    text: "Existing decision",
    stageNames: ["Development"],
    owner: "Owner",
    impact: "Impact",
  };
}

export function makeSection(
  overrides: { status?: "draft" | "submitted" } = {},
): FillFromToolbarSection {
  return {
    reportSectionId: SECTION_ID,
    reportId: REPORT_ID,
    authorId: AUTHOR_ID,
    authorName: "Test Lead",
    authorRole: "lead" as const,
    version: 1,
    status: overrides.status ?? ("draft" as const),
    submittedAt: null,
    referencedProjects: [],
    projects: [testProject()],
    items: [testItem()],
    risks: [],
    decisions: [testDecision()],
    priorities: [
      {
        id: "77777777-7777-4777-8777-777777777777",
        rank: 1,
        text: "Priority text",
      },
    ],
    activities: [],
    reviews: [],
  };
}

interface SubmittedHistoryRow {
  sectionId: string;
  reportId: string;
  periodStart: Date;
  periodEnd: Date;
  reportStatus: string;
  sectionStatus: string;
  submittedAt: Date;
  publishedAt: Date;
}

export function submittedHistory(sourceSectionId: string): SubmittedHistoryRow[] {
  return [
    {
      sectionId: sourceSectionId,
      reportId: "99999999-9999-4999-8999-999999999990",
      periodStart: new Date("2026-06-08T00:00:00Z"),
      periodEnd: new Date("2026-06-14T00:00:00Z"),
      reportStatus: "published",
      sectionStatus: "submitted",
      submittedAt: new Date("2026-06-13T10:00:00Z"),
      publishedAt: new Date("2026-06-14T10:00:00Z"),
    },
  ];
}

interface HarnessOptions {
  sectionStatus?: "draft" | "submitted";
  byPeriodReadOnly?: boolean;
  canRequestReopen?: boolean;
  byPeriodQueryFn?: () => Promise<unknown>;
  myHistory?: readonly unknown[];
  unifiedActivityView?: boolean;
}

type Procedures = Parameters<typeof createMockTRPC>[0];

function byPeriodResponse(opts: HarnessOptions) {
  return {
    section: makeSection(opts.sectionStatus === undefined ? {} : { status: opts.sectionStatus }),
    readOnly: opts.byPeriodReadOnly ?? false,
    // Server-computed; default true so Request-Reopen tests have a precondition.
    canRequestReopen: opts.canRequestReopen ?? opts.sectionStatus === "submitted",
    publishedLineage: { itemStableIds: [], decisionStableIds: [] },
  };
}

function reportProcedures(opts: HarnessOptions): Procedures {
  return [
    {
      path: ["ai", "availability"],
      query: { availability: "not_configured" },
    },
    {
      path: ["reports", "getActive"],
      query: {
        reportId: REPORT_ID,
        reportSectionId: SECTION_ID,
        authorName: "Test Lead",
        authorRole: "lead" as const,
      },
    },
    {
      path: ["reports", "myHistory"],
      query: { items: opts.myHistory ?? [] },
    },
    { path: ["reports", "saveDraft"], mutation: true },
    { path: ["reports", "submit"], mutation: true },
  ];
}

function leadFormProcedures(opts: HarnessOptions): Procedures {
  return [
    {
      path: ["leadForm", "byPeriod"],
      query: opts.byPeriodQueryFn ?? (() => byPeriodResponse(opts)),
    },
    {
      path: ["leadForm", "viewSettings"],
      query: { unifiedActivityView: opts.unifiedActivityView ?? false },
    },
    { path: ["leadForm", "revoke"], mutation: true },
    { path: ["leadForm", "fillFrom"], mutation: true },
    { path: ["leadForm", "requestReopen"], mutation: true },
    { path: ["leadForm", "assistant"], mutation: true },
    { path: ["leadForm", "resolvePlan"], mutation: true },
    { path: ["leadForm", "restorePlan"], mutation: true },
    { path: ["leadForm", "promotePlan"], mutation: true },
    { path: ["leadForm", "crossAuthors"], query: [] },
    { path: ["leadForm", "crossAuthorContent"], query: [] },
  ];
}

const OTHER_PROCEDURES: Procedures = [
  { path: ["review", "dashboard"] },
  { path: ["archive", "list"] },
  { path: ["weeklyReport", "get"] },
  { path: ["admin", "snapshot"] },
  { path: ["admin", "getSettings"] },
];

function wrapperWith(
  queryClient: QueryClient,
  proxy: ReturnType<typeof createMockTRPC>["proxy"],
): (props: { children: ReactNode }) => JSX.Element {
  return ({ children }) => (
    <QueryClientProvider client={queryClient}>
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
        <TRPCProxyContext.Provider value={proxy}>
          <LeadReportAssistantStore>{children}</LeadReportAssistantStore>
        </TRPCProxyContext.Provider>
      </SessionContext.Provider>
    </QueryClientProvider>
  );
}

export function buildHarness(opts: HarnessOptions = {}): {
  Wrapper: (props: { children: ReactNode }) => JSX.Element;
  captured: Record<string, CapturedMutation>;
  queryClient: QueryClient;
} {
  const { proxy, captured } = createMockTRPC([
    ...reportProcedures(opts),
    ...leadFormProcedures(opts),
    ...OTHER_PROCEDURES,
  ]);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return { Wrapper: wrapperWith(queryClient, proxy), captured, queryClient };
}
