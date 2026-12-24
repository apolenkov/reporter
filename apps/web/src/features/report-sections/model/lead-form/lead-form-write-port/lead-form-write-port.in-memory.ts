import type {
  PromotePlanInput,
  ReportSectionReadModel,
  ResolvePlanInput,
  RestorePlanInput,
  SubmitSectionPayload,
} from "@weeklyreport/shared";

import type {
  LeadFormDraftSaveInput,
  LeadFormFillFromInput,
  LeadFormReopenInput,
  LeadFormWritePending,
  LeadFormWritePort,
} from "./lead-form-write-port";

export interface InMemoryLeadFormWriteHandlers {
  readonly saveDraft: (input: LeadFormDraftSaveInput) => Promise<ReportSectionReadModel>;
  readonly submit: (input: SubmitSectionPayload) => Promise<ReportSectionReadModel>;
  readonly resolvePlan?: LeadFormWritePort["resolvePlan"];
  readonly restorePlan?: LeadFormWritePort["restorePlan"];
  readonly promotePlan?: LeadFormWritePort["promotePlan"];
  readonly fillFrom?: LeadFormWritePort["fillFrom"];
  readonly revoke?: LeadFormWritePort["revoke"];
  readonly requestReopen?: LeadFormWritePort["requestReopen"];
}

interface InMemoryLeadFormWriteCalls {
  readonly saveDraft: LeadFormDraftSaveInput[];
  readonly submit: SubmitSectionPayload[];
  readonly resolvePlan: ResolvePlanInput[];
  readonly restorePlan: RestorePlanInput[];
  readonly promotePlan: PromotePlanInput[];
  readonly fillFrom: LeadFormFillFromInput[];
  readonly revoke: { readonly reportSectionId: string }[];
  readonly requestReopen: LeadFormReopenInput[];
}

const IDLE: LeadFormWritePending = {
  saveDraft: false,
  submit: false,
  resolvePlan: false,
  restorePlan: false,
  promotePlan: false,
  fillFrom: false,
  revoke: false,
  reopen: false,
};

export interface InMemoryLeadFormWriteAdapter extends LeadFormWritePort {
  readonly calls: InMemoryLeadFormWriteCalls;
}

function emptyCalls(): InMemoryLeadFormWriteCalls {
  return {
    saveDraft: [],
    submit: [],
    resolvePlan: [],
    restorePlan: [],
    promotePlan: [],
    fillFrom: [],
    revoke: [],
    requestReopen: [],
  };
}

// Keeps every input before the handler answers, so a refused call is recorded too.
function recording<TInput, TResult>(
  received: TInput[],
  answer: (input: TInput) => Promise<TResult>,
): (input: TInput) => Promise<TResult> {
  return async (input) => {
    received.push(input);
    return answer(input);
  };
}

type PlanCommand = "resolvePlan" | "restorePlan" | "promotePlan";

function configured<TName extends PlanCommand>(
  handlers: InMemoryLeadFormWriteHandlers,
  name: TName,
): NonNullable<InMemoryLeadFormWriteHandlers[TName]> {
  const handler = handlers[name];
  if (!handler) {
    throw new Error(`In-memory ${name} handler is not configured`);
  }
  return handler;
}

function planCommands(
  handlers: InMemoryLeadFormWriteHandlers,
  calls: InMemoryLeadFormWriteCalls,
): Pick<LeadFormWritePort, PlanCommand> {
  return {
    resolvePlan: recording(calls.resolvePlan, async (input) =>
      configured(handlers, "resolvePlan")(input),
    ),
    restorePlan: recording(calls.restorePlan, async (input) =>
      configured(handlers, "restorePlan")(input),
    ),
    promotePlan: recording(calls.promotePlan, async (input) =>
      configured(handlers, "promotePlan")(input),
    ),
  };
}

// The commands a test may leave out succeed without a handler.
function lifecycleCommands(
  handlers: InMemoryLeadFormWriteHandlers,
  calls: InMemoryLeadFormWriteCalls,
): Pick<LeadFormWritePort, "fillFrom" | "revoke" | "requestReopen"> {
  return {
    fillFrom: recording(calls.fillFrom, async (input) =>
      handlers.fillFrom ? handlers.fillFrom(input) : { success: true as const, copiedItems: 0 },
    ),
    revoke: recording(calls.revoke, async (input) =>
      handlers.revoke ? handlers.revoke(input) : { success: true as const },
    ),
    requestReopen: recording(calls.requestReopen, async (input) =>
      handlers.requestReopen ? handlers.requestReopen(input) : { success: true as const },
    ),
  };
}

// Deterministic adapter for tests at the editor's external seam.
export function createInMemoryLeadFormWriteAdapter(
  handlers: InMemoryLeadFormWriteHandlers,
  pending: Partial<LeadFormWritePending> = {},
): InMemoryLeadFormWriteAdapter {
  const calls = emptyCalls();
  return {
    pending: { ...IDLE, ...pending },
    calls,
    saveDraft: recording(calls.saveDraft, async (input) => handlers.saveDraft(input)),
    submit: recording(calls.submit, async (input) => handlers.submit(input)),
    ...planCommands(handlers, calls),
    ...lifecycleCommands(handlers, calls),
  };
}
