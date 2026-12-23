import { Inject, Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { MS_PER_WEEK } from "@weeklyreport/shared";

import { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import { AUDIT_LOGGER, type AuditLogger } from "../../../lib/audit-logger.js";
import { SnapshotAdminService } from "../../admin/index.js";
import { lockAllReminderPolicies, pauseReminderRulesForReport } from "../../reminders/index.js";
import { buildTransition } from "../domain/period-transition.js";

// A per-candidate archive outcome: `skipped` is the benign lost-race no-op,
// `failed` is a real write error that must be reported on the tick result.
type ArchiveCandidateOutcome =
  | { readonly archived: true; readonly periodId: string }
  | { readonly archived: false; readonly reason: "skipped" }
  | {
      readonly archived: false;
      readonly reason: "failed";
      readonly error: string;
    };

// The guarded write behind an archive attempt: `failed` carries the write error
// that must surface on the tick result, `written` the compare-and-set count
// (0 means a concurrent writer already archived or reopened the period).
type ArchiveWrite =
  | { readonly outcome: "failed"; readonly error: string }
  | { readonly outcome: "written"; readonly count: number };

// What one scheduler tick did, period by period.
export interface PeriodTickTally {
  readonly periodIds: readonly string[];
  readonly failures: readonly {
    readonly periodId: string;
    readonly error: string;
  }[];
}

export type AutoArchiverResult =
  | { readonly archived: false; readonly reason: "disabled" }
  | ({ readonly archived: true } & PeriodTickTally);

interface ArchiveCandidate {
  readonly id: string;
  readonly publishedAt: Date | null;
}

function addArchiveOutcome(
  tally: PeriodTickTally,
  periodId: string,
  outcome: ArchiveCandidateOutcome,
): PeriodTickTally {
  if (outcome.archived) {
    return { ...tally, periodIds: [...tally.periodIds, outcome.periodId] };
  }
  return outcome.reason === "failed"
    ? { ...tally, failures: [...tally.failures, { periodId, error: outcome.error }] }
    : tally;
}

// Archives published Reports past publishedAt + retention. 0 weeks = never.
// 00:15 UTC offsets period-creator (00:05) to avoid lock contention.
// See openspec/specs/period-dual-state.
@Injectable()
export class AutoArchiverScheduler {
  private readonly logger = new Logger(AutoArchiverScheduler.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(SnapshotAdminService)
    private readonly snapshotAdminService: SnapshotAdminService,
    @Inject(AUDIT_LOGGER) private readonly auditLogger: AuditLogger,
  ) {}

  @Cron("15 0 * * *", { timeZone: "UTC" })
  async runDaily(): Promise<void> {
    await this.runOnce(new Date());
  }

  // Test seam: returns archived periodIds and per-row failures without
  // scraping audit calls.
  async runOnce(now: Date): Promise<AutoArchiverResult> {
    const settings = await this.snapshotAdminService.getSettings();
    if (settings.autoArchiveWeeksAfterPublish <= 0) {
      return { archived: false, reason: "disabled" };
    }

    const weeksMs = settings.autoArchiveWeeksAfterPublish * MS_PER_WEEK;
    const cutoff = new Date(now.getTime() - weeksMs);

    const candidates = await this.findCandidates(cutoff);
    const { periodIds, failures } = await this.archiveInTurn(candidates);

    return { archived: true, periodIds, failures };
  }

  private findCandidates(cutoff: Date): Promise<ArchiveCandidate[]> {
    return this.prisma.report.findMany({
      where: {
        status: "published",
        archived: false,
        publishedAt: { lt: cutoff, not: null },
        // Reopened periods keep status=published/archived=false but periodState=open;
        // without this guard they would be auto-archived mid-edit.
        periodState: { not: "open" },
      },
      // Keep the exact publication instant selected by this scan. The write
      // below must match it as well, otherwise a reopen+republish between the
      // scan and the CAS can make a fresh publication look stale.
      select: { id: true, publishedAt: true },
    });
  }

  // Folded sequentially — awaiting the pending tally before the next write
  // keeps one guarded write in flight at a time; a failure must not abort
  // the remaining rows.
  private archiveInTurn(candidates: readonly ArchiveCandidate[]): Promise<PeriodTickTally> {
    return candidates.reduce<Promise<PeriodTickTally>>(
      async (pending, candidate) => {
        const tally = await pending;
        // `publishedAt: { not: null }` in the scan makes this non-null at runtime;
        // fail closed if the database ever returns an inconsistent row.
        const outcome =
          candidate.publishedAt === null
            ? ({ archived: false, reason: "skipped" } as const)
            : await this.archiveCandidate(candidate.id, candidate.publishedAt);
        return addArchiveOutcome(tally, candidate.id, outcome);
      },
      Promise.resolve({ periodIds: [], failures: [] }),
    );
  }

  // The periodId when this run is the one that archived it; a concurrent
  // writer that won the race is a benign skip, a write error is a failure.
  private async archiveCandidate(
    periodId: string,
    expectedPublishedAt: Date,
  ): Promise<ArchiveCandidateOutcome> {
    const write = await this.writeArchive(periodId, expectedPublishedAt);
    if (write.outcome === "failed") {
      this.reportWriteFailure(periodId, write.error);
      return { archived: false, reason: "failed", error: write.error };
    }

    if (write.count === 0) {
      this.reportSkipped(periodId);
      return { archived: false, reason: "skipped" };
    }

    // The archive transaction has committed. The log line and the audit event
    // only report that outcome, so they are best-effort and stay outside the
    // write guard: a failing audit transport must not turn the committed
    // archive into a reported failure (and must not re-run the write).
    this.reportArchived(periodId);
    return { archived: true, periodId };
  }

  // Compare-and-set on the full selected publication identity. A reopen
  // followed by republish can leave the same id published and non-archived;
  // matching publishedAt prevents this stale scan from archiving it. A write
  // error is returned as data, so the caller keeps a failed write distinct from
  // a committed archive.
  private async writeArchive(periodId: string, expectedPublishedAt: Date): Promise<ArchiveWrite> {
    try {
      const count = await this.prisma.$transaction(async (tx) => {
        await lockAllReminderPolicies(tx);
        const result = await tx.report.updateMany({
          where: {
            id: periodId,
            archived: false,
            periodStatus: "published",
            publishedAt: expectedPublishedAt,
          },
          data: buildTransition("autoArchive", {}),
        });
        if (result.count === 1) {
          await pauseReminderRulesForReport(tx, periodId);
        }
        return result.count;
      });
      return { outcome: "written", count };
    } catch (error) {
      return {
        outcome: "failed",
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  private reportArchived(periodId: string): void {
    this.guardReport(`auto-archive log period=${periodId}`, () => {
      this.logger.log(`auto-archive period=${periodId}`);
    });
    // The audit reports the committed outcome as well; keep it independent from
    // the log line so a broken log sink cannot swallow the compliance trail.
    this.guardReport(`auto-archive audit period=${periodId}`, () => {
      this.auditLogger.periodAutoArchive({
        periodId,
        from: "published",
        to: "archived",
      });
    });
  }

  private reportWriteFailure(periodId: string, error: string): void {
    this.guardReport(`auto-archive failure period=${periodId}`, () => {
      this.logger.error(`auto-archive failed period=${periodId}: ${error}`);
    });
  }

  private reportSkipped(periodId: string): void {
    this.guardReport(`auto-archive skip period=${periodId}`, () => {
      this.logger.log(
        `auto-archive skipped period=${periodId}: reopened or archived by a concurrent writer`,
      );
    });
  }

  // Reporting a decided outcome is best-effort: a throwing log or audit must
  // not change that outcome, skip the other report, or abort the remaining
  // candidates. The fallback line is guarded as well, so an unusable log sink
  // cannot escape into the fold that processes the remaining rows.
  private guardReport(what: string, report: () => void): void {
    try {
      report();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      try {
        this.logger.error(`${what} report failed: ${message}`);
      } catch {
        // Nothing left to report to; the decided outcome stays authoritative.
      }
    }
  }
}
