"use client";

import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { useMemo } from "react";

import type { CrossAuthorRow } from "../../item-status/lead-cross-author";
import type { LeadFormGeneration } from "../lead-form-generation";
import { buildLeadSubmitReadiness, buildReadinessProducts } from "../lead-form-submit-context";
import type { LeadFormWritePort } from "../lead-form-write-port/lead-form-write-port";
import { useLeadFormDraftCore } from "./use-lead-form-draft-core";

interface UseLeadFormDraftArgs {
  readonly writePort: LeadFormWritePort;
  readonly generation: LeadFormGeneration | null;
  readonly serverSection: ReportSectionReadModel | null | undefined;
  readonly sectionIdForActions: string | null;
  readonly serverReadOnly: boolean;
  readonly refetchSection: () => Promise<unknown>;
  // Server-static feed; readiness re-applies its overrides in the Everyone lens.
  readonly crossAuthors: readonly CrossAuthorRow[];
  readonly isEveryone: boolean;
}

// Compose the core draft lifecycle with readiness derived from the current
// draft and cross-author inputs.
function useLeadFormDraftImpl({
  writePort,
  generation,
  serverSection,
  sectionIdForActions,
  serverReadOnly,
  refetchSection,
  crossAuthors,
  isEveryone,
}: UseLeadFormDraftArgs) {
  const core = useLeadFormDraftCore({
    writePort,
    generation,
    serverSection,
    sectionIdForActions,
    serverReadOnly,
    refetchSection,
  });

  const readinessProducts = useMemo(
    () => (core.draft ? buildReadinessProducts(core.draft, isEveryone, crossAuthors) : []),
    [core.draft, isEveryone, crossAuthors],
  );
  const submitReadiness = buildLeadSubmitReadiness({
    draftSection: core.draft,
    draftPayload: core.draftPayload,
    products: readinessProducts,
    autosaveState: core.autosave.state,
    submitPending: writePort.pending.submit,
  });
  return { ...core, submitReadiness };
}
export function useLeadFormDraft(
  ...args: Parameters<typeof useLeadFormDraftImpl>
): ReturnType<typeof useLeadFormDraftImpl> {
  return useLeadFormDraftImpl(...args);
}
