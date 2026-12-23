import { Inject, Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import {
  mapPrismaToAuthorReportSection,
  reportSectionFullInclude,
} from "@weeklyreport/report-persistence";

import { PrismaService } from "../../../../infrastructure/prisma/prisma.service";
import { currentEditableReportWhere } from "../../../../lib/logger/report-lifecycle.js";
import type {
  RetainedSource,
  RetainedSourceReader,
  RetainedSourceRequest,
} from "../../application/report-sections-2/retained-incomplete-records.service.js";
import { privateDraftOwnerWhere } from "../lead-form/private-draft-entitlement.js";

const sourceReportSelect = {
  periodStart: true,
  periodEnd: true,
  status: true,
  periodStatus: true,
  archived: true,
} as const;

/**
 * The report the lead form edits now. Same pick as the form's route (newest
 * started editable report, id as the tie-break), so "on the current form"
 * means the same report in recovery, history and the form.
 */
export async function queryCurrentFormReportId(
  prisma: Prisma.TransactionClient,
): Promise<string | null> {
  const current = await prisma.report.findFirst({
    where: currentEditableReportWhere(),
    orderBy: [{ periodStart: "desc" }, { id: "desc" }],
    select: { id: true },
  });
  return current?.id ?? null;
}

/**
 * Ownership and the actor's current active authoring role are part of the same
 * statement that selects the section, so a foreign, demoted or deactivated
 * actor gets the same empty answer as a missing source.
 */
function findOwnSourceRow(
  prisma: PrismaService,
  { actorId, reportId, reportSectionId }: RetainedSourceRequest,
) {
  return prisma.reportSection.findFirst({
    where: {
      id: reportSectionId,
      reportId,
      ...privateDraftOwnerWhere(actorId),
    },
    include: {
      ...reportSectionFullInclude,
      report: { select: sourceReportSelect },
    },
    relationLoadStrategy: "join",
  });
}

/**
 * Reads one own source section for private recovery. Read-only: it never
 * provisions a section and writes nothing.
 */
export async function queryRetainedSource(
  prisma: PrismaService,
  request: RetainedSourceRequest,
): Promise<RetainedSource | null> {
  const row = await findOwnSourceRow(prisma, request);
  if (!row) return null;

  const { report, ...sectionRow } = row;
  const section = mapPrismaToAuthorReportSection(sectionRow);
  return {
    reportId: section.reportId,
    reportSectionId: section.reportSectionId,
    periodStart: report.periodStart,
    periodEnd: report.periodEnd,
    lifecycle: {
      status: report.status,
      periodStatus: report.periodStatus,
      archived: report.archived,
    },
    onCurrentForm: (await queryCurrentFormReportId(prisma)) === section.reportId,
    risks: section.risks,
    decisions: section.decisions,
  };
}

/** Prisma adapter for the private recovery read. */
@Injectable()
export class RetainedSourcePrismaReader implements RetainedSourceReader {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  readOwnSource(request: RetainedSourceRequest): Promise<RetainedSource | null> {
    return queryRetainedSource(this.prisma, request);
  }
}
