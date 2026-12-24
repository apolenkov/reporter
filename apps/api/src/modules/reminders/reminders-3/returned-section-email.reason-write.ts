import type { Prisma } from "@prisma/client";

import {
  buildReturnedSectionEmailDedupeKey,
  type ReturnedSectionEmailDedupeKeyParts,
} from "../reminders-dedupe-key.js";

/**
 * A repeated return keeps the section version, so it deduplicates against the
 * first letter. Called in the verdict transaction: while that letter is still
 * pending it takes the new reason. A claimed or finished letter is left as is.
 */
export async function replacePendingReturnedSectionReason(
  tx: Prisma.TransactionClient,
  input: ReturnedSectionEmailDedupeKeyParts & { readonly reason: string },
): Promise<void> {
  await tx.$executeRaw`
    UPDATE "ReturnedSectionEmail"
    SET "queuePayload" = jsonb_set("queuePayload", '{reason}', to_jsonb(${input.reason}::text)),
        "updatedAt" = CURRENT_TIMESTAMP
    WHERE "dedupeKey" = ${buildReturnedSectionEmailDedupeKey(input)}
      AND "status" = 'pending'::"ReminderExecutionStatus"
  `;
}
