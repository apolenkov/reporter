import type { JobTraceContext } from "../../../lib/dev-auth-fence/job-trace-context.js";
import type { ReminderQueueJobData } from "../reminders-editable-report/reminders-queue-payload.js";

export type ReminderJobContext = JobTraceContext;

export interface ReminderEnqueueOptions {
  /** Replace only a terminal job retained under the same execution id. */
  readonly replaceTerminal?: boolean;
}

export interface ReminderDelivery extends ReminderEnqueueOptions {
  readonly context: ReminderJobContext;
}

export interface RemindersEnqueuer {
  readonly enqueue: (
    executionId: string,
    data: ReminderQueueJobData,
    delivery: ReminderDelivery,
  ) => Promise<void>;
}

export interface RemindersTelemetry {
  readonly captureJobContext: () => ReminderJobContext;
  readonly recordUncertainDelivery: (count: number) => void;
}

export const REMINDERS_ENQUEUER = Symbol("RemindersEnqueuer");
export const REMINDERS_TELEMETRY = Symbol("RemindersTelemetry");

export const NOOP_REMINDERS_TELEMETRY: RemindersTelemetry = {
  captureJobContext: () => ({}),
  recordUncertainDelivery: () => undefined,
};
