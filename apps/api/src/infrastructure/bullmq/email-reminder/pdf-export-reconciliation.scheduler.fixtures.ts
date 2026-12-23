import type {
  PdfExportJobIdentity,
  PdfExportPendingCandidate,
  PdfExportTerminalState,
} from "../../../modules/pdf-export/index.js";

// `in` keeps an explicit `undefined` — an id-less delivery — distinct
// from an omitted option that defaults to the dispatch-correct id.
export function fixtureQueueJobId(
  input: { readonly jobId: string; readonly queueId?: string | undefined },
  generation: number | undefined,
): string | undefined {
  if ("queueId" in input) return input.queueId;
  return generation === undefined ? input.jobId : `${input.jobId}-g${generation}`;
}

export type ReconcileTerminalState = (
  identity: PdfExportJobIdentity,
  loadCurrentTerminalState: () => Promise<PdfExportTerminalState | null>,
) => Promise<boolean>;

// The service owns candidate paging and the quarantine write; runOnce hands
// it a live probe answering whether `${jobId}-g${generation}` is in the queue.
export type OrphanQueueProbe = (
  candidate: Pick<PdfExportPendingCandidate, "jobId" | "generation">,
) => Promise<boolean>;

export type ScanOrphanedPendingExports = (hasQueueJob: OrphanQueueProbe) => Promise<unknown>;
