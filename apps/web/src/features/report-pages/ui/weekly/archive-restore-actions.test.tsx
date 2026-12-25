// both archive controls lock while any lifecycle write is in flight.
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ArchiveRestoreActions } from "./archive-restore-actions";

// The page builds one lifecycle guard from the three mutation families, so the
// component receives the collapsed flag plus the two pending labels.
function mutationState(
  pending: {
    readonly archive?: boolean;
    readonly restore?: boolean;
    readonly publishOrReopen?: boolean;
  } = {},
) {
  const isArchivePending = pending.archive ?? false;
  const isRestorePending = pending.restore ?? false;
  return {
    isLifecyclePending: isArchivePending || isRestorePending || (pending.publishOrReopen ?? false),
    archiveLabel: isArchivePending ? "Archiving…" : "Archive",
    restoreLabel: isRestorePending ? "Restoring…" : "Restore",
  };
}

const noop = () => undefined;

describe("ArchiveRestoreActions lifecycle guard", () => {
  it.each([
    [
      "archive",
      "a publish/reopen write",
      { pending: { publishOrReopen: true }, archived: false, label: "Archive" },
    ],
    [
      "restore",
      "a publish/reopen write",
      { pending: { publishOrReopen: true }, archived: true, label: "Restore" },
    ],
    [
      "restore",
      "an archive write",
      { pending: { archive: true }, archived: true, label: "Restore" },
    ],
  ] as const)(
    "disables %s while %s is in flight",
    // Table-driven case: the callback arguments follow the case-tuple positions.
    (_control, _pendingWrite, { pending, archived, label }) => {
      render(
        <ArchiveRestoreActions
          archived={archived}
          periodStatus="published"
          periodLabel="Week 16"
          onArchive={noop}
          onRestore={noop}
          onClearFailure={noop}
          mutationState={mutationState(pending)}
        />,
      );
      expect(screen.getByRole("button", { name: label })).toBeDisabled();
    },
  );

  it.each([
    ["archive", false, "Archive this report"],
    ["restore", true, "Restore this report"],
  ] as const)(
    "keeps %s enabled when no lifecycle write is in flight",
    // Table-driven case: the callback arguments follow the case-tuple positions.
    (_control, archived, label) => {
      render(
        <ArchiveRestoreActions
          archived={archived}
          periodStatus="published"
          periodLabel="Week 16"
          onArchive={noop}
          onRestore={noop}
          onClearFailure={noop}
          mutationState={mutationState()}
        />,
      );
      expect(screen.getByRole("button", { name: label })).toBeEnabled();
    },
  );
});
