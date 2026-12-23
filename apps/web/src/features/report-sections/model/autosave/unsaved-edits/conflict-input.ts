import type { ReportSectionReadModel } from "@weeklyreport/shared";

import { editsSince, type UnsavedEdit } from "./unsaved-edit";

type Section = ReportSectionReadModel | null;

// Both sides of a conflict at the moment it happens: the draft on screen and
// the saved section it was based on. Mutation stays inside this store.
export interface ConflictInput {
  readonly observeDraft: (draft: Section, version: number) => void;
  readonly observeRecovery: (open: boolean) => void;
  /** The draft now starts from this section, delivered by a read. */
  readonly rebase: (section: ReportSectionReadModel) => void;
  /** The same after a write of this section, before a read confirms it. */
  readonly confirmSaved: (section: ReportSectionReadModel) => void;
  readonly notePatch: () => void;
  readonly claimPatch: () => void;
  readonly sectionId: () => string;
  readonly version: () => number;
  readonly lost: () => readonly UnsavedEdit[];
}

interface LiveInput {
  draft: Section;
  version: number;
  recoveryOpen: boolean;
}

function createBaseline() {
  const held: { base: Section } = { base: null };
  return {
    base: (): Section => held.base,
    rebase: (section: ReportSectionReadModel): void => {
      held.base = section;
    },
    confirmSaved: (section: ReportSectionReadModel): void => {
      if (held.base?.reportSectionId === section.reportSectionId) held.base = section;
    },
  };
}

// The edits a record editor took into its own save.
function createPatchClaim() {
  const held: { beforePatch: Section; claimed: ReadonlySet<string> } = {
    beforePatch: null,
    claimed: new Set(),
  };
  return {
    note: (draft: Section): void => {
      held.beforePatch = draft;
    },
    claim: (draft: Section): void => {
      const { beforePatch } = held;
      held.claimed = new Set(
        beforePatch && draft ? editsSince(beforePatch, draft).map((edit) => edit.key) : [],
      );
    },
    holds: (key: string): boolean => held.claimed.has(key),
  };
}

function lostEdits(
  base: Section,
  draft: Section,
  isKeptByEditor: (key: string) => boolean,
): readonly UnsavedEdit[] {
  return base && draft ? editsSince(base, draft).filter((edit) => !isKeptByEditor(edit.key)) : [];
}

export function createConflictInput(): ConflictInput {
  const baseline = createBaseline();
  const patch = createPatchClaim();
  const live: LiveInput = { draft: null, version: 0, recoveryOpen: false };
  return {
    observeDraft: (draft, version) => {
      live.draft = draft;
      live.version = version;
    },
    observeRecovery: (open) => {
      live.recoveryOpen = open;
    },
    rebase: baseline.rebase,
    confirmSaved: baseline.confirmSaved,
    notePatch: () => {
      patch.note(live.draft);
    },
    claimPatch: () => {
      patch.claim(live.draft);
    },
    sectionId: () => live.draft?.reportSectionId ?? "",
    version: () => live.version,
    // While an editor shows its refused input for recovery, that input is not
    // lost: the editor keeps it and asks before it is discarded.
    lost: () =>
      lostEdits(baseline.base(), live.draft, (key) => live.recoveryOpen && patch.holds(key)),
  };
}
