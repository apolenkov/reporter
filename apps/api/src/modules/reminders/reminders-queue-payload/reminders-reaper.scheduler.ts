import { Inject, Injectable, Logger } from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";

import { RemindersPrismaRepository } from "../reminders-2/reminders.prisma-repository";
import { RemindersService } from "../reminders-2/reminders.service";

// A row committed `queued` whose enqueue never happened has no job, no
// `failed` marker and a pinned dedupeKey, so nothing else retries it. This
// age is well past the seconds-scale insert→enqueue window.
const STUCK_QUEUED_TIMEOUT_MS = 900_000;

// Past this conservative bound, a `sending` row has an unknowable SMTP
// outcome. It becomes terminal and observable; automation never resends it.
const STUCK_SENDING_TIMEOUT_MS = 1_800_000;

const UNREADABLE_PAYLOAD_ERROR = "The stored letter cannot be read; return the section again.";

// Reclaims ONLY `queued` rows; a `sending` row is an in-flight send whose
// re-enqueue could duplicate. Re-enqueue is safe against a late original: the
// deterministic jobId dedups at the queue and the CAS send guard sends once.
@Injectable()
export class RemindersReaperScheduler {
  private readonly logger = new Logger(RemindersReaperScheduler.name);

  constructor(
    @Inject(RemindersService) private readonly service: RemindersService,
    @Inject(RemindersPrismaRepository)
    private readonly repository: RemindersPrismaRepository,
  ) {}

  @Cron(CronExpression.EVERY_10_MINUTES)
  async reapStuckQueued(): Promise<void> {
    await this.runOnce(new Date());
  }

  private async processEach<T extends { readonly id: string }>(
    items: readonly T[],
    failureMessage: string,
    process: (item: T) => Promise<void>,
  ): Promise<void> {
    for (const item of items) {
      await this.processIsolated(item, failureMessage, process);
    }
  }

  // Per-row isolation: one failure never aborts the rest.
  private async processIsolated<T extends { readonly id: string }>(
    item: T,
    failureMessage: string,
    process: (item: T) => Promise<void>,
  ): Promise<void> {
    try {
      await process(item);
    } catch (error: unknown) {
      this.logger.error(failureMessage, {
        executionId: item.id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private async reenqueueReturnedSectionEmails(olderThan: Date): Promise<void> {
    const { records, unreadableIds } =
      await this.repository.listStuckQueuedReturnedSectionEmails(olderThan);
    for (const executionId of unreadableIds) {
      this.logger.error("reaper skipped a returned section email with an unreadable payload", {
        executionId,
      });
    }
    // Left pending, such rows would stay the oldest and in time fill the whole batch.
    await this.processEach(
      unreadableIds.map((id) => ({ id })),
      "reaper failed to close an unreadable returned section email",
      ({ id }) => this.service.markReturnedSectionEmailFailed(id, UNREADABLE_PAYLOAD_ERROR),
    );
    await this.processEach(
      records,
      "reaper failed to re-enqueue stuck returned section email",
      (record) => this.service.reEnqueueStuckReturnedSectionEmail(record),
    );
  }

  async runOnce(now: Date): Promise<void> {
    const olderThan = new Date(now.getTime() - STUCK_QUEUED_TIMEOUT_MS);
    const stuck = await this.repository.listStuckQueuedExecutions(olderThan);
    await this.processEach(stuck, "reaper failed to re-enqueue stuck execution", (execution) =>
      this.service.reEnqueueStuckExecution(execution),
    );

    await this.reenqueueReturnedSectionEmails(olderThan);

    const sendingCutoff = new Date(now.getTime() - STUCK_SENDING_TIMEOUT_MS);
    await this.service.reconcileStuckSendingExecutions(sendingCutoff);
    await this.service.reconcileStuckSendingReturnedSectionEmails(sendingCutoff);
  }
}
