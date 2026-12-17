import type {
  PromotePlanInput,
  ReportSectionReadModel,
  ResolvePlanInput,
  RestorePlanInput,
} from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import type { AutosaveSnapshot } from "../autosave/autosave-types";
import type { LeadFormGeneration } from "./lead-form-generation";
import { leadFormGenerationOf } from "./lead-form-generation";
import {
  type LeadFormOutcomeResult,
  LeadFormWriteError,
  type LeadFormWritePort,
} from "./lead-form-write-port/lead-form-write-port";

export type ResolvePlanCommandInput = Omit<ResolvePlanInput, "reportSectionId" | "version">;
export type RestorePlanCommandInput = Omit<RestorePlanInput, "reportSectionId" | "version">;
export type PromotePlanCommandInput = Omit<PromotePlanInput, "reportSectionId" | "version">;

const COMMAND_ID_REUSED_KEY = "outcomes.commandIdReused" as const;

export interface OutcomeScope {
  readonly key: string;
  readonly generation: LeadFormGeneration;
  readonly sectionId: string;
  readonly authorId: string;
}

export interface OutcomeCommandContext {
  readonly scope: OutcomeScope;
  readonly draftSection: ReportSectionReadModel;
  readonly version: number;
  readonly locale?: AppLocale | undefined;
}

export type PreparedOutcomeCommand =
  | {
      readonly kind: "resolve";
      readonly scopeKey: string;
      readonly input: ResolvePlanInput;
    }
  | {
      readonly kind: "restore";
      readonly scopeKey: string;
      readonly input: RestorePlanInput;
    }
  | {
      readonly kind: "promote";
      readonly scopeKey: string;
      readonly input: PromotePlanInput;
    };

export interface OutcomeCoordinatorArgs {
  readonly writePort: LeadFormWritePort;
  readonly generation: LeadFormGeneration | null;
  readonly sectionId: string | null;
  readonly draftSection: ReportSectionReadModel | null;
  readonly version: number;
  readonly autosave: AutosaveSnapshot;
  readonly readOnly: boolean;
  readonly submitted: boolean;
  readonly acceptVersion: (sectionId: string, next: number) => boolean;
  readonly adoptServerSection: (section: ReportSectionReadModel) => void;
}

export function outcomeScopeOf(
  generation: LeadFormGeneration | null,
  sectionId: string | null,
  draftSection: ReportSectionReadModel | null,
): OutcomeScope | null {
  if (
    !generation ||
    !sectionId ||
    draftSection?.reportSectionId !== sectionId ||
    leadFormGenerationOf(draftSection) !== generation
  ) {
    return null;
  }
  return {
    key: `${generation}:${draftSection.authorId}`,
    generation,
    sectionId,
    authorId: draftSection.authorId,
  };
}

export function portOutcomePending(writePort: LeadFormWritePort): boolean {
  return (
    writePort.pending.resolvePlan || writePort.pending.restorePlan || writePort.pending.promotePlan
  );
}

export function blockedReasonOf(
  args: OutcomeCoordinatorArgs,
  scope: OutcomeScope | null,
  locallyPending: boolean,
  locale: AppLocale = "en",
): string | null {
  const t = createTranslatorFor(locale, "leadShell");
  if (scope === null) return t("outcomes.sectionUnavailable");
  if (args.readOnly) return t("outcomes.sectionReadOnly");
  if (args.submitted) return t("outcomes.sectionSubmitted");
  if (args.writePort.pending.submit) {
    return t("outcomes.waitForSubmit");
  }
  if (args.autosave.state === "error") {
    return t("outcomes.retryAutosave");
  }
  if (args.autosave.dirty || args.autosave.isInFlight) {
    return t("outcomes.waitForAutosave");
  }
  if (args.writePort.pending.saveDraft) {
    return t("outcomes.waitForAutosave");
  }
  if (locallyPending || portOutcomePending(args.writePort)) {
    return t("outcomes.waitForOutcome");
  }
  if (
    args.writePort.pending.fillFrom ||
    args.writePort.pending.revoke ||
    args.writePort.pending.reopen
  ) {
    return t("outcomes.waitForUpdate");
  }
  return null;
}

export function commandError(message: string): LeadFormWriteError {
  return new LeadFormWriteError("error", message);
}

function currentRecordId(
  draftSection: ReportSectionReadModel,
  stableId: string,
  t: ReturnType<typeof createTranslatorFor<"leadShell">>,
): string {
  const current = draftSection.items.find((candidate) => candidate.stableId === stableId);
  if (!current?.id) {
    throw commandError(t("outcomes.itemChangedOnServer"));
  }
  return current.id;
}

export function prepareResolveCommand(
  registry: Map<string, PreparedOutcomeCommand>,
  input: ResolvePlanCommandInput,
  sourceStableId: string | null,
  { scope, draftSection, version, locale = "en" }: OutcomeCommandContext,
): ResolvePlanInput {
  const t = createTranslatorFor(locale, "leadShell");
  const existing = registry.get(input.commandId);
  if (existing) {
    if (existing.kind !== "resolve") {
      throw commandError(t(COMMAND_ID_REUSED_KEY));
    }
    return existing.input;
  }
  const source = (() => {
    if (input.source.kind !== "current") return input.source;
    if (sourceStableId === null) {
      throw commandError(t("outcomes.itemNoStableId"));
    }
    return {
      ...input.source,
      recordId: currentRecordId(draftSection, sourceStableId, t),
    };
  })();
  const prepared: ResolvePlanInput = {
    ...input,
    source,
    reportSectionId: scope.sectionId,
    version,
  };
  registry.set(input.commandId, {
    kind: "resolve",
    scopeKey: scope.key,
    input: prepared,
  });
  return prepared;
}

export function prepareRestoreCommand(
  registry: Map<string, PreparedOutcomeCommand>,
  input: RestorePlanCommandInput,
  stableId: string,
  { scope, draftSection, version, locale = "en" }: OutcomeCommandContext,
): RestorePlanInput {
  const t = createTranslatorFor(locale, "leadShell");
  const existing = registry.get(input.commandId);
  if (existing) {
    if (existing.kind !== "restore") {
      throw commandError(t(COMMAND_ID_REUSED_KEY));
    }
    return existing.input;
  }
  const prepared: RestorePlanInput = {
    ...input,
    recordId: currentRecordId(draftSection, stableId, t),
    reportSectionId: scope.sectionId,
    version,
  };
  registry.set(input.commandId, {
    kind: "restore",
    scopeKey: scope.key,
    input: prepared,
  });
  return prepared;
}

export function preparePromoteCommand(
  registry: Map<string, PreparedOutcomeCommand>,
  input: PromotePlanCommandInput,
  stableId: string,
  { scope, draftSection, version, locale = "en" }: OutcomeCommandContext,
): PromotePlanInput {
  const t = createTranslatorFor(locale, "leadShell");
  const existing = registry.get(input.commandId);
  if (existing) {
    if (existing.kind !== "promote") {
      throw commandError(t(COMMAND_ID_REUSED_KEY));
    }
    return existing.input;
  }
  const prepared: PromotePlanInput = {
    ...input,
    recordId: currentRecordId(draftSection, stableId, t),
    reportSectionId: scope.sectionId,
    version,
  };
  registry.set(input.commandId, {
    kind: "promote",
    scopeKey: scope.key,
    input: prepared,
  });
  return prepared;
}

export function resultMatchesScope(result: LeadFormOutcomeResult, scope: OutcomeScope): boolean {
  return (
    result.section.reportSectionId === scope.sectionId &&
    result.section.authorId === scope.authorId &&
    leadFormGenerationOf(result.section) === scope.generation
  );
}
