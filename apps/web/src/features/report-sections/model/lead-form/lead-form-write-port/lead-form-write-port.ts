import type {
  ItemOutcomeResult,
  PromotePlanInput,
  ReportSectionReadModel,
  ResolvePlanInput,
  RestorePlanInput,
  SubmitSectionPayload,
} from "@weeklyreport/shared";

import type { DraftSaveContent } from "../../lead-form-2/lead-section-draft-payload";

/**
 * A draft save as the form issues it: an unfinished risk or decision travels
 * with its missing detail as null. The transport adds the deletion intents.
 */
export type LeadFormDraftSaveInput = DraftSaveContent & {
  readonly version: number;
};

/** An outcome command's result with its section in the form's shape. */
export type LeadFormOutcomeResult = Omit<ItemOutcomeResult, "section"> & {
  readonly section: ReportSectionReadModel;
};

export interface LeadFormFillFromInput {
  readonly targetSectionId: string;
  readonly sourceSectionId: string;
  readonly version: number;
}

export interface LeadFormReopenInput {
  readonly reportSectionId: string;
  readonly reason?: string | undefined;
}

export interface LeadFormWritePending {
  readonly saveDraft: boolean;
  readonly submit: boolean;
  readonly resolvePlan: boolean;
  readonly restorePlan: boolean;
  readonly promotePlan: boolean;
  readonly fillFrom: boolean;
  readonly revoke: boolean;
  readonly reopen: boolean;
}

export type LeadFormWriteErrorKind = "conflict" | "error" | "ambiguous" | "restriction";

export class LeadFormWriteError extends Error {
  override name = "LeadFormWriteError";

  constructor(
    readonly kind: LeadFormWriteErrorKind,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
  }
}

export interface LeadFormWritePort {
  readonly pending: LeadFormWritePending;
  readonly saveDraft: (input: LeadFormDraftSaveInput) => Promise<ReportSectionReadModel>;
  readonly submit: (input: SubmitSectionPayload) => Promise<ReportSectionReadModel>;
  readonly resolvePlan: (input: ResolvePlanInput) => Promise<LeadFormOutcomeResult>;
  readonly restorePlan: (input: RestorePlanInput) => Promise<LeadFormOutcomeResult>;
  readonly promotePlan: (input: PromotePlanInput) => Promise<LeadFormOutcomeResult>;
  readonly fillFrom: (input: LeadFormFillFromInput) => Promise<{
    readonly success: true;
    readonly copiedItems: number;
    // Authoritative post-fill section, so the caller can adopt it as a
    // self-write baseline instead of reporting a spurious external conflict.
    readonly section?: ReportSectionReadModel;
  }>;
  readonly revoke: (input: {
    readonly reportSectionId: string;
  }) => Promise<{ readonly success: true }>;
  readonly requestReopen: (input: LeadFormReopenInput) => Promise<{ readonly success: true }>;
}

export function isLeadFormWriteConflict(error: unknown): boolean {
  return error instanceof LeadFormWriteError && error.kind === "conflict";
}
