import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, type RenderHookResult } from "@testing-library/react";
import { type UserSession, userSessionSchema } from "@weeklyreport/shared";
import { type ReactNode } from "react";

import type { SessionState } from "../../../../../../shared/lib/auth/session-provider";
import { SessionContext } from "../../../../../../shared/lib/auth/session-provider";
import { TRPCProxyContext } from "../../../../../../shared/lib/trpc/trpc-context";
import type { CrossAuthorContentRow } from "../../../../../report-sections";
import type { LeadFormDataResult } from "../use-lead-form-data/use-lead-form-data";
import { useLeadFormData } from "../use-lead-form-data/use-lead-form-data";
import type { LeadFormRequiredReadState } from "../use-lead-form-data/use-lead-form-required-reads";
import type { BuildTRPCResult } from "./use-lead-form-data.fixture";
import {
  buildTRPC,
  OTHER_USER_ID,
  REPORT_ID,
  SECTION_ID,
  USER_ID,
} from "./use-lead-form-data.fixture";

export function retryRequiredRead(state: LeadFormRequiredReadState): Promise<unknown> {
  if (state.status !== "error") {
    throw new Error("Expected a failed required read");
  }
  return state.retry();
}

export const VISIBILITY_KEY = `leadRecordVisibility:${USER_ID}:${REPORT_ID}`;

export function makeSession(
  overrides: Partial<SessionState> = {},
  userId: string = USER_ID,
): SessionState {
  return {
    user: {
      id: userId,
      name: "Test Lead",
      email: "lead@example.com",
      role: "lead",
    },
    organization: null,
    isLoading: false,
    isAuthenticated: true,
    ...overrides,
  };
}

interface HarnessOptions {
  session?: SessionState;
  active?: unknown;
  pinnedReportId?: string;
  redirectToCanonical?: boolean;
  isSlidesMode?: boolean;
  queryFailures?: { viewSettings?: boolean; crossAuthors?: boolean };
  byPeriodQueryFn?: (input: unknown) => unknown;
}

interface SessionHolder {
  current: SessionState;
}

interface RenderDataResult extends RenderHookResult<LeadFormDataResult, unknown>, BuildTRPCResult {
  readonly qc: QueryClient;
  readonly sessionHolder: SessionHolder;
}

export function renderData(options: HarnessOptions = {}): RenderDataResult {
  const trpc = buildTRPC(options.active, options.queryFailures, options.byPeriodQueryFn);
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const sessionHolder = { current: options.session ?? makeSession() };
  function Wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <QueryClientProvider client={qc}>
        <TRPCProxyContext.Provider value={trpc.proxy}>
          <SessionContext.Provider value={sessionHolder.current}>
            {children}
          </SessionContext.Provider>
        </TRPCProxyContext.Provider>
      </QueryClientProvider>
    );
  }
  const rendered = renderHook(
    () =>
      useLeadFormData({
        isSlidesMode: options.isSlidesMode ?? false,
        ...(options.pinnedReportId !== undefined ? { reportId: options.pinnedReportId } : {}),
        ...(options.redirectToCanonical !== undefined
          ? { redirectToCanonical: options.redirectToCanonical }
          : {}),
      }),
    { wrapper: Wrapper },
  );
  return { ...rendered, ...trpc, qc, sessionHolder };
}

export function trustedViewer(userId: string, role: "lead" | "head" = "lead"): UserSession {
  return userSessionSchema.parse({
    userId,
    email: "synthetic@example.test",
    name: "Synthetic Viewer",
    lastName: "Viewer",
    firstName: "Synthetic",
    middleName: null,
    role,
    activeReportId: REPORT_ID,
    activeReportSectionId: SECTION_ID,
    reportingGroupName: "Synthetic Group",
  });
}

export function foreignFixture(text: string): readonly CrossAuthorContentRow[] {
  const project = { projectId: "80000000-0000-4000-8000-000000000001" };
  return [
    {
      authorId: OTHER_USER_ID,
      authorName: "Synthetic Coowner",
      authorRole: "lead",
      items: [
        {
          id: "90000000-0000-4000-8000-000000000001",
          projectId: project.projectId,
          type: "current",
          text,
          workflowStatus: "in_progress",
          stageNames: ["Development"],
        },
      ],
      risks: [],
      decisions: [],
    },
  ];
}
