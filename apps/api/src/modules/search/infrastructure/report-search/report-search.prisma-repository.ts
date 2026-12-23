import { Inject, Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { parsePublishedSnapshot } from "@weeklyreport/report-persistence";
import { MAX_PUBLISHED_PERIODS } from "@weeklyreport/shared";

import { PrismaService } from "../../../../infrastructure/prisma/prisma.service.js";
import { reportSectionFullInclude } from "../../../report-sections/index.js";
import {
  type ReportSearchRepository,
  ReportSearchResultSetTooLargeError,
  type ReportSourceOptions,
} from "../../application/report-assistant-2/report-search.repository.js";
import { normalizeEntityReference } from "../../domain/decision-classification/entity-alias-index.js";
import type { SelectableReportSource } from "../../domain/period-source-selection/period-source-selection.js";
import type { ReportOccurrence } from "../../domain/period-source-selection/report-retrieval.types.js";
import {
  liveOccurrence,
  snapshotOccurrence,
} from "../openai-compatible/report-occurrence.mapper.js";
interface ReportSourceRow {
  readonly id: string;
  readonly periodStart: Date;
  readonly status: "draft" | "published";
  readonly periodStatus: "open" | "published" | "reopened";
  readonly periodState: "scheduled" | "open" | "published" | "archived";
  readonly weekLabel: string | null;
  readonly archived: boolean;
  readonly publishedSnapshot: Prisma.JsonValue | null;
}
const DEFAULT_PUBLISHED_COUNT = 3;
const ISO_DATE_LENGTH = 10;
const LIVE_REPORT_LIFECYCLE_WHERE = {
  archived: false,
  periodState: "open",
  OR: [
    { status: "draft", periodStatus: "open" },
    { status: "published", periodStatus: "reopened" },
  ],
} satisfies Prisma.ReportWhereInput;
const PUBLISHED_REPORT_LIFECYCLE_WHERE = {
  status: "published",
  periodStatus: "published",
  OR: [
    { archived: false, periodState: "published" },
    { archived: true, periodState: "archived" },
  ],
} satisfies Prisma.ReportWhereInput;
const periodLabel = (row: Pick<ReportSourceRow, "periodStart" | "weekLabel">): string =>
  row.weekLabel ?? row.periodStart.toISOString().slice(0, ISO_DATE_LENGTH);
const isLiveRow = (row: ReportSourceRow): boolean => {
  const isLiveDraft = row.status === "draft" && row.periodStatus === "open";
  const isLiveReopened = row.status === "published" && row.periodStatus === "reopened";
  return (isLiveDraft || isLiveReopened) && row.periodState === "open" && !row.archived;
};
const isPublishedSnapshotRow = (row: ReportSourceRow): boolean =>
  row.status === "published" &&
  row.periodStatus === "published" &&
  ((row.periodState === "published" && !row.archived) ||
    (row.periodState === "archived" && row.archived)) &&
  row.publishedSnapshot !== null;
const sourceKind = (row: ReportSourceRow): SelectableReportSource["source"] | null => {
  if (isLiveRow(row)) return "live";
  return isPublishedSnapshotRow(row) ? "snapshot" : null;
};
function toSource(row: ReportSourceRow): SelectableReportSource | null {
  const source = sourceKind(row);
  if (source === null) return null;
  return {
    reportId: row.id,
    periodId: row.id,
    periodLabel: periodLabel(row),
    periodStart: row.periodStart,
    periodStatus: row.periodStatus,
    source,
  };
}
type ReportSourceMetadata = Omit<ReportSourceRow, "publishedSnapshot">;
type PublishedMode = NonNullable<ReportSourceOptions["publishedMode"]>;
interface PublishedSelection {
  readonly mode: PublishedMode;
  readonly take: number;
}
const publishedSelection = (options: ReportSourceOptions): PublishedSelection => {
  const mode = options.publishedMode ?? "latest";
  const requestedCount = options.publishedCount ?? DEFAULT_PUBLISHED_COUNT;
  if (requestedCount < 0 || requestedCount > MAX_PUBLISHED_PERIODS) {
    throw new ReportSearchResultSetTooLargeError();
  }
  const take = mode === "all" || mode === "named" ? MAX_PUBLISHED_PERIODS + 1 : requestedCount;
  return { mode, take };
};
const rowsNamedBy = (
  rows: readonly ReportSourceMetadata[],
  { publishedMode, publishedLabels }: ReportSourceOptions,
): readonly ReportSourceMetadata[] =>
  publishedMode === "named" && publishedLabels
    ? rows.filter((row) =>
        publishedLabels.some(
          (label) => normalizeEntityReference(label) === normalizeEntityReference(periodLabel(row)),
        ),
      )
    : rows;
const sharedProductRows = async (
  tx: Prisma.TransactionClient,
  actorId: string,
  authorIds: readonly string[],
) =>
  authorIds.length > 0
    ? tx.stageAssignment.findMany({
        where: {
          userId: { in: [...authorIds] },
          project: {
            archived: false,
            stageAssignments: { some: { userId: actorId } },
          },
        },
        select: { userId: true, projectId: true },
      })
    : [];
const productIdsByAuthor = (
  rows: readonly Readonly<{ userId: string; projectId: string }>[],
): ReadonlyMap<string, readonly string[]> => {
  const grouped = new Map<string, Set<string>>();
  for (const row of rows) {
    const productIds = grouped.get(row.userId) ?? new Set<string>();
    productIds.add(row.projectId);
    grouped.set(row.userId, productIds);
  }
  return new Map([...grouped].map(([authorId, ids]) => [authorId, [...ids]]));
};
const REPORT_SOURCE_METADATA_SELECT = {
  id: true,
  periodStart: true,
  status: true,
  periodStatus: true,
  periodState: true,
  weekLabel: true,
  archived: true,
} as const;

@Injectable()
export class ReportSearchPrismaRepository implements ReportSearchRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  async getSourceGeneration(): Promise<bigint> {
    const state = await this.prisma.semanticSourceState.findUnique({
      where: { id: "singleton" },
      select: { generation: true },
    });
    if (!state) throw new Error("Semantic source generation is not initialized");
    return state.generation;
  }
  async listSources(options: ReportSourceOptions = {}): Promise<readonly SelectableReportSource[]> {
    const selection = publishedSelection(options);
    const currentRows = await this.prisma.report.findMany({
      where: LIVE_REPORT_LIFECYCLE_WHERE,
      select: REPORT_SOURCE_METADATA_SELECT,
      orderBy: [{ periodStart: "desc" }, { id: "desc" }],
    });
    const namedRows = rowsNamedBy(await this.listPublishedRows(selection), options);
    const snapshotById = await this.loadSnapshotsById(namedRows.map((row) => row.id));
    return [...currentRows, ...namedRows]
      .map((row) =>
        toSource({
          ...row,
          publishedSnapshot:
            row.periodStatus === "published" ? (snapshotById.get(row.id) ?? null) : null,
        }),
      )
      .filter((source): source is SelectableReportSource => source !== null);
  }
  private async listPublishedRows({
    mode,
    take,
  }: PublishedSelection): Promise<readonly ReportSourceMetadata[]> {
    if (mode === "none") return [];
    const rows = await this.prisma.report.findMany({
      where: {
        ...PUBLISHED_REPORT_LIFECYCLE_WHERE,
      },
      select: REPORT_SOURCE_METADATA_SELECT,
      orderBy: [{ periodStart: "desc" }, { id: "desc" }],
      take,
    });
    if ((mode === "all" || mode === "named") && rows.length > MAX_PUBLISHED_PERIODS) {
      throw new ReportSearchResultSetTooLargeError();
    }
    return rows;
  }
  private async loadSnapshotsById(
    publishedIds: string[],
  ): Promise<ReadonlyMap<string, Prisma.JsonValue>> {
    const snapshots =
      publishedIds.length > 0
        ? await this.prisma.report.findMany({
            where: {
              id: { in: publishedIds },
              ...PUBLISHED_REPORT_LIFECYCLE_WHERE,
            },
            select: { id: true, publishedSnapshot: true },
          })
        : [];
    return new Map(snapshots.map((row) => [row.id, row.publishedSnapshot]));
  }
  async getAuthorizationSnapshot(
    actorId: string,
    reportIds: readonly string[],
    authorIds: readonly string[],
  ): Promise<{
    readonly ownSectionReportIds: readonly string[];
    readonly sharedProductIdsByAuthor: ReadonlyMap<string, readonly string[]>;
  }> {
    return this.prisma.$transaction(
      async (tx) => {
        const ownSections = await tx.reportSection.findMany({
          where: { reportId: { in: [...reportIds] }, authorId: actorId },
          select: { reportId: true },
        });
        const sharedRows = await sharedProductRows(tx, actorId, authorIds);
        return {
          ownSectionReportIds: ownSections.map((row) => row.reportId),
          sharedProductIdsByAuthor: productIdsByAuthor(sharedRows),
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }
  async loadOccurrences(
    sources: readonly SelectableReportSource[],
  ): Promise<readonly ReportOccurrence[]> {
    const occurrences = await Promise.all(sources.map((source) => this.loadOccurrence(source)));
    return occurrences.filter((occurrence): occurrence is ReportOccurrence => occurrence !== null);
  }
  private async loadOccurrence(source: SelectableReportSource): Promise<ReportOccurrence | null> {
    return source.source === "live"
      ? this.loadLiveOccurrence(source)
      : this.loadSnapshotOccurrence(source);
  }
  private async loadLiveOccurrence(
    source: SelectableReportSource,
  ): Promise<ReportOccurrence | null> {
    const report = await this.prisma.report.findUnique({
      where: {
        id: source.reportId,
        ...LIVE_REPORT_LIFECYCLE_WHERE,
        periodStatus: source.periodStatus,
      },
      include: {
        sections: {
          include: reportSectionFullInclude,
          orderBy: [{ author: { name: "asc" } }, { id: "asc" }],
        },
      },
    });
    return report ? liveOccurrence(source, report.sections) : null;
  }
  private async loadSnapshotOccurrence(
    source: SelectableReportSource,
  ): Promise<ReportOccurrence | null> {
    const report = await this.prisma.report.findUnique({
      where: {
        id: source.reportId,
        ...PUBLISHED_REPORT_LIFECYCLE_WHERE,
      },
      select: { publishedSnapshot: true },
    });
    const snapshot = parsePublishedSnapshot(report?.publishedSnapshot);
    return snapshot?.reportId === source.reportId ? snapshotOccurrence(source, snapshot) : null;
  }
}
