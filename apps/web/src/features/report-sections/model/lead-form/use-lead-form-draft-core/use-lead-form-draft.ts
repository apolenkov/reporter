"use client";

import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { useMemo } from "react";

import { useAppLocale } from "../../../../../i18n/provider";
import type { CrossAuthorRow } from "../../item-status/lead-cross-author";
import { sectionToDraftPayload } from "../../lead-form-2/lead-section-draft-payload";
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

// An effect seeds the draft, so the server page and the first paint show the section
// as it was read. Saving and patches wait for the seeded draft.
function useSeededDraft(
  core: LeadFormDraftCore,
  serverSection: ReportSectionReadModel | null | undefined,
) {
  const unseeded = core.draft === null ? (serverSection ?? null) : null;
  const draft = core.draft ?? unseeded;
  const draftPayload = useMemo(
    () => (unseeded ? sectionToDraftPayload(unseeded) : core.draftPayload),
    [unseeded, core.draftPayload],
  );
  return { unseeded, draft, draftPayload };
}

// Compose the core draft lifecycle with readiness derived from the current
// draft and cross-author inputs.
export function useLeadFormDraft(args: UseLeadFormDraftArgs): LeadFormDraft {
  const { writePort, serverSection, crossAuthors, isEveryone } = args;
  const locale = useAppLocale();
  const core = useLeadFormDraftCore(args);
  const { unseeded, draft, draftPayload } = useSeededDraft(core, serverSection);
  const readinessProducts = useMemo(
    () => (draft ? buildReadinessProducts(draft, isEveryone, crossAuthors) : []),
    [draft, isEveryone, crossAuthors],
  );
  const submitReadiness = buildLeadSubmitReadiness({
    draftSection: draft,
    draftPayload,
    products: readinessProducts,
    autosaveState: core.autosave.state,
    submitPending: writePort.pending.submit,
    locale,
  });
  return {
    ...core,
    draft,
    draftPayload,
    isSubmitted: unseeded ? unseeded.status === "submitted" : core.isSubmitted,
    version: unseeded ? unseeded.version : core.version,
    submitReadiness,
  };
}
