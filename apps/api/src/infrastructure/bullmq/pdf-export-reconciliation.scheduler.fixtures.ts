import type {
  PdfExportJobIdentity,
  PdfExportPendingCandidate,
  PdfExportTerminalState,
} from "../../modules/pdf-export/index.js";

export type ReconcileTerminalState = (
  identity: PdfExportJobIdentity,
  loadCurrentTerminalState: () => Promise<PdfExportTerminalState | null>,
) => Promise<boolean>;

// The service owns candidate paging and the quarantine write; runOnce hands
// it a live probe answering whether `${jobId}-g${generation}` is in the queue.
export type OrphanQueueProbe = (
  candidate: Pick<PdfExportPendingCandidate, "jobId" | "generation">,
) => Promise<boolean>;

export type ScanOrphanedPendingExports = (
  hasQueueJob: OrphanQueueProbe,
) => Promise<unknown>;
