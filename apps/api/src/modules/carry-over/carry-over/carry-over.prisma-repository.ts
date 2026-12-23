import { Inject, Injectable } from "@nestjs/common";
import {
  type CarryOverExecution,
  type CarryOverRecord,
  type ReportSectionReadModel,
} from "@weeklyreport/shared";

import { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import { isUniqueViolation } from "../../../lib/logger/prisma-unique-violation.js";
import {
  mapPrismaToReportSection,
  reportSectionFullInclude,
  requirePublishedSnapshot,
} from "../../report-sections/index.js";
import { mapPrismaToExecution } from "../carry-over-2/carry-over.replay";
import {
  CarryOverConflictError,
  type CarryOverRepository,
  type CarryOverResult,
  type ExistingCarryOverExecution,
  type TargetReportState,
} from "../carry-over-2/carry-over.service";
import { writeCarryOver } from "../carry-over-2/carry-over.write-transaction";
import {
  areCarryOverRecordsCoveredBySections,
  recordedTargetRows,
} from "../carry-over-2/carry-over-participants";
import { requirePrimaryTargetSection } from "../carry-over-row-writes";

// Multi-section clone can exceed Prisma's default 5s under load.
const CARRY_OVER_TX_TIMEOUT_MS = 15_000;
// Only this unique index signals a concurrent carry; any other P2002 inside
// the transaction is a real write failure and must propagate unswallowed.
const CARRY_OVER_DEDUPE_INDEX = "CarryOverExecution_dedupeKey_key";

@Injectable()
export class CarryOverPrismaRepository implements CarryOverRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async findExecutionByDedupeKey(dedupeKey: string): Promise<CarryOverExecution | null> {
    const result = await this.readExecutionByDedupeKey(dedupeKey);
    return result?.execution ?? null;
  }

  async findExecutionWithRecordsByDedupeKey(
    dedupeKey: string,
  ): Promise<ExistingCarryOverExecution | null> {
    return this.readExecutionByDedupeKey(dedupeKey);
  }

  private async readExecutionByDedupeKey(dedupeKey: string): Promise<{
    execution: CarryOverExecution;
    records: CarryOverRecord[];
  } | null> {
    const row = await this.prisma.carryOverExecution.findUnique({
      where: { dedupeKey },
      include: { records: true },
    });

    return row ? mapPrismaToExecution(row) : null;
  }

  // Latest report with periodEnd ≤ target.periodStart; total order periodEnd, createdAt, id.
  async findPreviousReportId(targetReportId: string): Promise<string | null> {
    const target = await this.prisma.report.findUnique({
      where: { id: targetReportId },
      select: { periodStart: true },
    });
    if (!target) return null;
    const previous = await this.prisma.report.findFirst({
      where: {
        id: { not: targetReportId },
        periodEnd: { lte: target.periodStart },
      },
      orderBy: [{ periodEnd: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      select: { id: true },
    });
    return previous?.id ?? null;
  }

  async getTargetReportState(targetReportId: string): Promise<TargetReportState | null> {
    const row = await this.prisma.report.findUnique({
      where: { id: targetReportId },
      select: {
        status: true,
        periodState: true,
        periodStatus: true,
        archived: true,
        autoPublished: true,
        autoArchived: true,
        publishedAt: true,
        publishedById: true,
        reopenedAt: true,
      },
    });

    return row;
  }

  async getSourceSections(sourceReportId: string): Promise<ReportSectionReadModel[]> {
    const report = await this.prisma.report.findUnique({
      where: { id: sourceReportId },
      select: { periodStatus: true, publishedSnapshot: true },
    });
    if (report?.periodStatus === "published") {
      // A closed source is a published artifact. Carry-over must replay the
      // exact publication even when recovery restored no live section graph or
      // a later edit mutated the old rows.
      return [...requirePublishedSnapshot(report.publishedSnapshot, sourceReportId).sections];
    }
    return this.readSectionsByReport(sourceReportId);
  }

  async getTargetSections(targetReportId: string): Promise<ReportSectionReadModel[]> {
    return this.readSectionsByReport(targetReportId);
  }

  private async readSectionsByReport(reportId: string): Promise<ReportSectionReadModel[]> {
    const rows = await this.prisma.reportSection.findMany({
      where: { reportId },
      include: reportSectionFullInclude,
    });
    return rows.map(mapPrismaToReportSection);
  }

  async saveCarryOver(
    execution: CarryOverExecution,
    records: CarryOverRecord[],
    targetSections: ReportSectionReadModel[],
  ): Promise<CarryOverResult> {
    try {
      return await this.prisma.$transaction(
        (tx) => writeCarryOver(tx, execution, { records, targetSections }),
        { timeout: CARRY_OVER_TX_TIMEOUT_MS },
      );
    } catch (error) {
      // A concurrent carry hits the dedupeKey index → resolve to the winner
      // (idempotent); other constraints re-throw — CarryOverConflictError from
      // the editability re-check propagates unchanged.
      if (
        isUniqueViolation(error, {
          index: CARRY_OVER_DEDUPE_INDEX,
          columns: ["dedupeKey"],
        })
      ) {
        return this.resolveDedupeRace(execution, targetSections);
      }
      throw error;
    }
  }

  private async resolveDedupeRace(
    execution: CarryOverExecution,
    plannedTargetSections: readonly ReportSectionReadModel[],
  ): Promise<CarryOverResult> {
    const recorded = await this.readExecutionByDedupeKey(execution.dedupeKey);
    if (!recorded) {
      throw new CarryOverConflictError(
        "Carry-over is already in progress for this source and target report.",
      );
    }
    // A losing plan may refer to a different report and a recorded row
    // may have been deleted. Resolve both the draft anchor and submission
    // guard from the winning report in one read.
    const winnerSections = await this.getTargetSections(recorded.execution.targetReportId);
    return {
      ...recorded,
      targetSection: selectWinnerAnchor(winnerSections, recorded, plannedTargetSections),
    };
  }
}

function selectWinnerAnchor(
  winnerSections: readonly ReportSectionReadModel[],
  winner: ExistingCarryOverExecution,
  plannedTargetSections: readonly ReportSectionReadModel[],
): ReportSectionReadModel {
  const rows = recordedTargetRows(winner.records);
  const plannedIds = new Set(
    plannedTargetSections
      .filter((section) => section.reportId === winner.execution.targetReportId)
      .map((section) => section.reportSectionId),
  );
  const draftSections = winnerSections.filter((section) => section.status !== "submitted");
  const planned = (section: ReportSectionReadModel) => plannedIds.has(section.reportSectionId);
  if (
    winnerSections.some(
      (section) => section.status === "submitted" && (planned(section) || rows.belongsTo(section)),
    ) ||
    (!areCarryOverRecordsCoveredBySections(winner.records, draftSections) &&
      winnerSections.some((section) => section.status === "submitted"))
  ) {
    throw new CarryOverConflictError(
      "Cannot verify the editable sections of the winning carry-over.",
    );
  }
  return (
    draftSections.find(rows.belongsTo) ??
    draftSections.find(planned) ??
    requirePrimaryTargetSection(draftSections)
  );
}
