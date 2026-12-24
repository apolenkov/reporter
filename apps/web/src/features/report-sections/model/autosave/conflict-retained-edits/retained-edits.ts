import type { ReportSectionReadModel } from "@weeklyreport/shared";

import { sectionToDraftPayload } from "../../lead-form-2/lead-section-draft-payload";
import type { AutosaveRequest, DraftSaveContent } from "../autosave-types";
import { sectionRevision } from "../use-lead-form-autosave/use-server-section-reseed";
import { captureUnfinishedRecords, type RetainedDraftRecords } from "./conflict-retained-records";
import { encodeDraftSaveComparisonKey } from "./draft-save-comparison-key";

// Server sections kept to resolve the base revision of a conflicting save.
const SECTION_HISTORY_LIMIT = 8;

export interface RetainedEdits {
  readonly base: ReportSectionReadModel;
  readonly attempted: DraftSaveContent;
  readonly awaitingNewer: boolean;
  readonly records: RetainedDraftRecords;
  readonly reportSectionId: string;
  readonly baseVersion: number;
  readonly texts: ReadonlyMap<string, string>;
}

// Only the item texts the Lead changed relative to the revision the failed save
// was based on; anything else in the stale payload is not the Lead's edit.
function changedItemTexts(
  payload: DraftSaveContent,
  base: ReportSectionReadModel,
): Map<string, string> {
  const baseTexts = new Map(base.items.map((item) => [item.stableId, item.text]));
  return new Map(
    payload.items.flatMap((item) => {
      if (!item.stableId) return [];
      const baseText = baseTexts.get(item.stableId);
      return baseText !== undefined && baseText !== item.text
        ? [[item.stableId, item.text] as const]
        : [];
    }),
  );
}

export function overlayItemTexts(
  section: ReportSectionReadModel,
  texts: ReadonlyMap<string, string>,
): ReportSectionReadModel {
  const textOf = (id: string | undefined) => (id === undefined ? undefined : texts.get(id));
  if (!section.items.some((item) => textOf(item.stableId) !== undefined)) return section;
  return {
    ...section,
    items: section.items.map((item) => {
      const text = textOf(item.stableId);
      return text === undefined ? item : { ...item, text };
    }),
  };
}

export function retainedAppliesTo(
  retained: RetainedEdits | null,
  section: ReportSectionReadModel | null,
): retained is RetainedEdits {
  return (
    retained?.reportSectionId === section?.reportSectionId &&
    retained !== null &&
    section !== null &&
    section.version >= retained.baseVersion
  );
}

export function rememberSection(
  history: Map<string, ReportSectionReadModel>,
  section: ReportSectionReadModel,
): void {
  history.set(sectionRevision(section), section);
  const oldest = history.keys().next().value;
  if (history.size > SECTION_HISTORY_LIMIT && oldest !== undefined) history.delete(oldest);
}

export function awaitingReadFor(
  retained: RetainedEdits | null,
  sectionId: string,
): RetainedEdits | null {
  return retained?.awaitingNewer && retained.reportSectionId === sectionId ? retained : null;
}

function editsAgainst(
  base: ReportSectionReadModel,
  edited: DraftSaveContent | null,
  { failed, previous }: { failed: AutosaveRequest; previous: RetainedEdits | null },
): Pick<RetainedEdits, "texts" | "records"> {
  if (!edited) return { texts: new Map(), records: { risks: [], decisions: [] } };
  return {
    texts: changedItemTexts(edited, base),
    records: captureUnfinishedRecords(edited, base, {
      attemptedPayload: failed.payload,
      retained: previous?.records,
    }),
  };
}

export function capturedEdits(
  failed: AutosaveRequest,
  current: DraftSaveContent | null,
  { base, previous }: { base: ReportSectionReadModel | undefined; previous: RetainedEdits | null },
): RetainedEdits | null {
  if (!base) return null;
  const { reportSectionId } = failed.payload;
  const edited = current?.reportSectionId === reportSectionId ? current : null;
  const { texts, records } = editsAgainst(base, edited, { failed, previous });
  if (texts.size === 0 && records.risks.length === 0 && records.decisions.length === 0) return null;
  return {
    reportSectionId,
    baseVersion: failed.version,
    texts,
    records,
    base,
    attempted: failed.payload,
    awaitingNewer: true,
  };
}

export function latestSection(
  history: Map<string, ReportSectionReadModel>,
  reportSectionId: string,
): ReportSectionReadModel | undefined {
  return [...history.values()]
    .filter((section) => section.reportSectionId === reportSectionId)
    .reduce<ReportSectionReadModel | undefined>(
      (latest, section) => (!latest || section.version > latest.version ? section : latest),
      undefined,
    );
}

/** The read is newer than the failed save and already holds exactly what is typed. */
export function isSettledByServer(
  retained: RetainedEdits | null,
  serverSection: ReportSectionReadModel | null | undefined,
  { acceptedVersion, payloadKey }: { acceptedVersion: number; payloadKey: string | null },
): boolean {
  return Boolean(
    retained &&
    serverSection?.reportSectionId === retained.reportSectionId &&
    serverSection.version > retained.baseVersion &&
    serverSection.version >= acceptedVersion &&
    encodeDraftSaveComparisonKey(sectionToDraftPayload(serverSection)) === payloadKey,
  );
}

/** The retained edits re-read from the latest input, or null when they lapse. */
export function recapturedInput(
  retained: RetainedEdits | null,
  heldKey: string | null,
  payload: DraftSaveContent | null,
): RetainedEdits | null {
  if (!retained || !(retained.awaitingNewer || heldKey === null)) return null;
  if (payload?.reportSectionId !== retained.reportSectionId) return null;
  return {
    ...retained,
    texts: changedItemTexts(payload, retained.base),
    records: captureUnfinishedRecords(payload, retained.base, {
      attemptedPayload: retained.attempted,
      retained: retained.records,
    }),
  };
}
