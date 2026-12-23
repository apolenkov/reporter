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
  base: Section;
  beforePatch: Section;
  claimed: ReadonlySet<string>;
  recoveryOpen: boolean;
}

export function createConflictInput(): ConflictInput {
  const live: LiveInput = {
    draft: null,
    version: 0,
    base: null,
    beforePatch: null,
    claimed: new Set(),
    recoveryOpen: false,
  };
  return {
    observeDraft: (draft, version) => {
      live.draft = draft;
      live.version = version;
    },
    observeRecovery: (open) => {
      live.recoveryOpen = open;
    },
    rebase: (section) => {
      live.base = section;
    },
    confirmSaved: (section) => {
      if (live.base?.reportSectionId === section.reportSectionId) live.base = section;
    },
    notePatch: () => {
      live.beforePatch = live.draft;
    },
    claimPatch: () => {
      const { beforePatch, draft } = live;
      live.claimed = new Set(
        beforePatch && draft ? editsSince(beforePatch, draft).map((edit) => edit.key) : [],
      );
    },
    sectionId: () => live.draft?.reportSectionId ?? "",
    version: () => live.version,
    // While an editor shows its refused input for recovery, that input is not
    // lost: the editor keeps it and asks before it is discarded.
    lost: () =>
      live.base && live.draft
        ? editsSince(live.base, live.draft).filter(
            (edit) => !live.recoveryOpen || !live.claimed.has(edit.key),
          )
        : [],
  };
}
