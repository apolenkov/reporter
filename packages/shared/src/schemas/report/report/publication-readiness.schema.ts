import { z } from "zod";

/** Validates the totals shown before a publication. */
export const publicationReadinessSchema = z
  .strictObject({
    approved: z.number().int().nonnegative(),
    reopenRequests: z.number().int().nonnegative(),
  })
  .readonly();

/** Approval and return-request totals shown before a publication. */
export type PublicationReadiness = z.infer<typeof publicationReadinessSchema>;
