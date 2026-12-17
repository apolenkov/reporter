"use client";

import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { useMemo } from "react";

import { useAppLocale } from "../../../../../i18n/provider";
import type { CrossAuthorRow } from "../../item-status/lead-cross-author";
import type { LeadSubmitReadiness } from "../../lead-submit-readiness/lead-submit-readiness";
import type { LeadFormGeneration } from "../lead-form-generation";
import { buildLeadSubmitReadiness, buildReadinessProducts } from "../lead-form-submit-context";
import type { LeadFormWritePort } from "../lead-form-write-port/lead-form-write-port";
import { type LeadFormDraftCore, useLeadFormDraftCore } from "./use-lead-form-draft-core";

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

interface LeadFormDraft extends LeadFormDraftCore {
  readonly submitReadiness: LeadSubmitReadiness;
}

// Compose the core draft lifecycle with readiness derived from the current
// draft and cross-author inputs.
export function useLeadFormDraft({
  writePort,
  generation,
  serverSection,
  sectionIdForActions,
  serverReadOnly,
  refetchSection,
  crossAuthors,
  isEveryone,
}: UseLeadFormDraftArgs): LeadFormDraft {
  const locale = useAppLocale();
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
    locale,
  });
  return { ...core, submitReadiness };
}
