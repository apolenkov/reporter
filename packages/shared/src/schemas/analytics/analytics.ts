import { z } from "zod";

import { trafficLightStatusSchema } from "../primitives/report-primitives.schema.js";
import { recordOmissionSummarySchema } from "../report-sections/record-omission-disclosure/record-omission.schema.js";

const isoDateOnly = z.iso.date();

/**
 * Frozen publication period dates in UTC with the omission disclosure of its
 * winning snapshot, scoped by the same admitted sections and requested lead or
 * Product filter as the facts. Required: a cached response without it is stale
 * and fails validation instead of reading as "nothing omitted".
 */
export const analyticsPeriodSchema = z
  .object({
    periodStart: isoDateOnly,
    periodEnd: isoDateOnly,
    reportId: z.uuid(),
    omissions: recordOmissionSummarySchema,
  })
  .readonly();
/** Readonly frozen publication period range. */
export type AnalyticsPeriod = z.infer<typeof analyticsPeriodSchema>;

/** Input window for traffic-light history (optional project/lead filter). */
export const trafficLightHistoryInputSchema = z
  .object({
    projectId: z.uuid().optional(),
    leadId: z.uuid().optional(),
    periodFrom: isoDateOnly,
    periodTo: isoDateOnly,
  })
  .readonly();
/** Traffic-light history query input. */
export type TrafficLightHistoryInput = z.infer<typeof trafficLightHistoryInputSchema>;

/** Nullable traffic-light status cell. */
const trafficLightCellSchema = trafficLightStatusSchema.nullable();
/** One period status cell (null = no data). */
export type TrafficLightCell = z.infer<typeof trafficLightCellSchema>;

// Null marks a period with nothing earlier in the response to compare with.
const newRiskSeriesSchema = z.array(z.number().int().nonnegative().nullable()).readonly();

/** One project row of period statuses, open risk counts and new risk counts. */
const trafficLightRowSchema = z
  .object({
    projectId: z.uuid(),
    projectName: z.string(),
    statuses: z.array(trafficLightCellSchema).readonly(),
    riskCounts: z.array(z.number().int().nonnegative()).readonly(),
    newRiskCounts: newRiskSeriesSchema,
  })
  .readonly();

interface SeriesPerPeriod {
  readonly values: readonly unknown[];
  readonly path: (string | number)[];
  readonly message: string;
}

function rowSeries(
  row: z.infer<typeof trafficLightRowSchema>,
  index: number,
): readonly SeriesPerPeriod[] {
  return [
    {
      values: row.statuses,
      path: ["rows", index, "statuses"],
      message: "Status count must match period count.",
    },
    {
      values: row.riskCounts,
      path: ["rows", index, "riskCounts"],
      message: "Risk count must match period count.",
    },
    {
      values: row.newRiskCounts,
      path: ["rows", index, "newRiskCounts"],
      message: "New risk count must match period count.",
    },
  ];
}

/** Periods × rows history matrix for the traffic-light chart. */
export const trafficLightHistoryOutputSchema = z
  .object({
    periods: z.array(analyticsPeriodSchema).readonly(),
    rows: z.array(trafficLightRowSchema).readonly(),
    openRisks: z.array(z.number().int().nonnegative()).readonly(),
    newRisksWithoutProduct: newRiskSeriesSchema,
  })
  .superRefine(({ periods, rows, openRisks, newRisksWithoutProduct }, context) => {
    const series: readonly SeriesPerPeriod[] = [
      ...rows.flatMap(rowSeries),
      {
        values: openRisks,
        path: ["openRisks"],
        message: "Open risk count must match period count.",
      },
      {
        values: newRisksWithoutProduct,
        path: ["newRisksWithoutProduct"],
        message: "New risk count must match period count.",
      },
    ];
    for (const { values, path, message } of series) {
      if (values.length !== periods.length) context.addIssue({ code: "custom", path, message });
    }
  })
  .readonly();
/** Traffic-light history response. */
export type TrafficLightHistoryOutput = z.infer<typeof trafficLightHistoryOutputSchema>;

/** Lead submission velocity window input. */
export const leadVelocityInputSchema = z
  .object({
    periodFrom: isoDateOnly,
    periodTo: isoDateOnly,
  })
  .readonly();
/** Lead velocity query input. */
export type LeadVelocityInput = z.infer<typeof leadVelocityInputSchema>;

/** One period’s lead submission counts. */
export const leadVelocityRowSchema = analyticsPeriodSchema
  .unwrap()
  .extend({
    leads: z
      .array(
        z
          .object({
            leadId: z.uuid(),
            leadName: z.string(),
            submittedSections: z.number().int().nonnegative(),
          })
          .readonly(),
      )
      .readonly(),
  })
  .readonly();
/** Lead velocity series (one row per period). */
export const leadVelocityOutputSchema = z.array(leadVelocityRowSchema).readonly();
/** Lead velocity response. */
export type LeadVelocityOutput = z.infer<typeof leadVelocityOutputSchema>;

/** Compare two ISO period dates. */
export const periodComparisonInputSchema = z
  .object({
    periodA: isoDateOnly,
    periodB: isoDateOnly,
  })
  .readonly();
/** Period comparison query input. */
export type PeriodComparisonInput = z.infer<typeof periodComparisonInputSchema>;

/** Per-project status and risk counts across two periods. */
const periodComparisonRowSchema = z
  .object({
    projectId: z.uuid(),
    projectName: z.string(),
    statusA: trafficLightCellSchema,
    statusB: trafficLightCellSchema,
    riskCountA: z.number().int().nonnegative(),
    riskCountB: z.number().int().nonnegative(),
    riskDelta: z.number().int(),
  })
  .readonly();
/** Period comparison matrix response. */
export const periodComparisonOutputSchema = z
  .object({
    periodA: analyticsPeriodSchema.nullable(),
    periodB: analyticsPeriodSchema.nullable(),
    rows: z.array(periodComparisonRowSchema).readonly(),
  })
  .readonly();
/** Period comparison response. */
export type PeriodComparisonOutput = z.infer<typeof periodComparisonOutputSchema>;
