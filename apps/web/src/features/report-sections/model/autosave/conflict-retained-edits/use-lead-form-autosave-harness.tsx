import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import type { JSX } from "react";

import { invalidateLeadForm } from "../../../../../shared/lib/query/cache-keys";
import { TRPCProxyContext } from "../../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../../test-utils/mock-trpc";
import { makeReportSectionFixture } from "../../../../../test-utils/report-section-fixtures";
import type { LeadFormDraftSaveInput } from "../../lead-form/lead-form-write-port/lead-form-write-port";
import {
  createInMemoryLeadFormWriteAdapter,
  type InMemoryLeadFormWriteAdapter,
} from "../../lead-form/lead-form-write-port/lead-form-write-port.in-memory";

export const AUTOSAVE_SECTION_ID = "11111111-1111-1111-1111-111111111111";
const PROJECT_ID = "22222222-2222-2222-2222-222222222222";

export function makeAutosavePayload(text = "first"): LeadFormDraftSaveInput {
  return {
    reportSectionId: AUTOSAVE_SECTION_ID,
    // The hook replaces this with its live version at mutate time.
    version: 1,
    status: "draft",
    projectStatuses: [{ projectId: PROJECT_ID, status: "green" }],
    stageStatuses: [],
    activityStatuses: [],
    items: [
      {
        projectId: PROJECT_ID,
        type: "current",
        text,
        tag: "tag",
        workflowStatus: "in_progress",
        carriedOver: false,
        stageNames: ["Development"],
      },
    ],
    risks: [],
    decisions: [],
  };
}

export function makeAutosavePayloadFor(sectionId: string, text: string): LeadFormDraftSaveInput {
  return { ...makeAutosavePayload(text), reportSectionId: sectionId };
}

export function makeAutosaveResponse(
  request: LeadFormDraftSaveInput,
  version = request.version + 1,
): ReportSectionReadModel {
  return makeReportSectionFixture({
    reportSectionId: request.reportSectionId,
    version,
  });
}

function recordingWritePort(
  mutationFn: (vars: LeadFormDraftSaveInput) => Promise<ReportSectionReadModel>,
  saved: () => void,
) {
  const calls: LeadFormDraftSaveInput[] = [];
  const writePort = createInMemoryLeadFormWriteAdapter({
    saveDraft: async (input) => {
      calls.push(input);
      const section = await mutationFn(input);
      saved();
      return section;
    },
    submit: () => Promise.reject(new Error("Unexpected submit")),
  });
  return { calls, writePort };
}

function harnessProviders(queryClient: QueryClient) {
  const { proxy } = createMockTRPC([
    { path: ["reports", "getActive"] },
    { path: ["reports", "myHistory"] },
    { path: ["leadForm", "byPeriod"] },
  ]);
  function wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
      </QueryClientProvider>
    );
  }
  return { proxy, wrapper };
}

export function buildAutosaveHarness(
  opts: {
    mutationFn?: (vars: LeadFormDraftSaveInput) => Promise<ReportSectionReadModel>;
  } = {},
): {
  wrapper: ({ children }: { children: ReactNode }) => JSX.Element;
  calls: LeadFormDraftSaveInput[];
  queryClient: QueryClient;
  writePort: InMemoryLeadFormWriteAdapter;
} {
  const userMutationFn =
    opts.mutationFn ??
    ((request: LeadFormDraftSaveInput) => Promise.resolve(makeAutosaveResponse(request)));
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const { proxy, wrapper } = harnessProviders(queryClient);
  const { calls, writePort } = recordingWritePort(userMutationFn, () => {
    invalidateLeadForm(queryClient, proxy);
  });
  return { wrapper, calls, queryClient, writePort };
}
