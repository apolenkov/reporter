import type { Prisma, PrismaClient } from "@prisma/client";

import { SEED_STAGES } from "../../support/seed-constants.js";

export interface UpsertArgs<T> {
  readonly create: T;
}

export function captureUpserts<T>(rows: T[]): {
  upsert({ create }: UpsertArgs<T>): Promise<Awaited<T>>;
} {
  return {
    upsert({ create }: UpsertArgs<T>) {
      rows.push(create);
      return Promise.resolve(create);
    },
  };
}

// The assignment writer reads the table back to learn the effective ownership,
// so the fake exposes both reads: no pre-existing row, and the captured rows.
export function captureAssignments(rows: Prisma.StageAssignmentCreateManyInput[]): {
  findUnique: () => Promise<null>;
  findMany: () => Promise<Prisma.StageAssignmentCreateManyInput[]>;
  upsert({
    create,
  }: UpsertArgs<Prisma.StageAssignmentCreateManyInput>): Promise<Prisma.StageAssignmentCreateManyInput>;
} {
  return {
    ...captureUpserts(rows),
    findUnique: () => Promise.resolve(null),
    findMany: () => Promise.resolve(rows),
  };
}

export interface DemoCapture {
  prisma: PrismaClient<Prisma.PrismaClientOptions, never>;
  sections: Prisma.ReportSectionUncheckedCreateInput[];
  assignments: Prisma.StageAssignmentCreateManyInput[];
  items: Prisma.ItemUncheckedCreateInput[];
  risks: Prisma.RiskUncheckedCreateInput[];
  decisions: Prisma.DecisionUncheckedCreateInput[];
}

export function captureDemo(): DemoCapture {
  const sections: Prisma.ReportSectionUncheckedCreateInput[] = [];
  const assignments: Prisma.StageAssignmentCreateManyInput[] = [];
  const items: Prisma.ItemUncheckedCreateInput[] = [];
  const risks: Prisma.RiskUncheckedCreateInput[] = [];
  const decisions: Prisma.DecisionUncheckedCreateInput[] = [];
  const noop = () => Promise.resolve(null);
  const noopMany = () => Promise.resolve({ count: 0 });
  // Capture the real phase writers at their Prisma boundary without a database.
  const prisma = {
    reportSection: captureUpserts(sections),
    stageAssignment: captureAssignments(assignments),
    item: {
      ...captureUpserts(items),
      update: noop,
      updateMany: noopMany,
    },
    risk: captureUpserts(risks),
    decision: captureUpserts(decisions),
    report: captureUpserts<Prisma.ReportUncheckedCreateInput>([]),
    projectStatus: captureUpserts<Prisma.ProjectStatusUncheckedCreateInput>([]),
    stageStatus: {
      ...captureUpserts<Prisma.StageStatusUncheckedCreateInput>([]),
      deleteMany: noopMany,
    },
  } as unknown as PrismaClient;

  return {
    prisma,
    sections,
    assignments,
    items,
    risks,
    decisions,
  };
}

// Prisma types a `String[]` create field as array-or-set; the writers only use
// the array form.
export const stageNamesOf = (value: unknown): readonly string[] =>
  Array.isArray(value) ? value.filter((name): name is string => typeof name === "string") : [];

export const ownedProjects = (
  demo: DemoCapture,
  authorId: string,
): {
  projectId: string;
  projectName: string;
  trafficLight: null;
  ownedStages: { stageId: string; stageName: string; sortOrder: number }[];
}[] => {
  const assignments = demo.assignments.filter((row) => row.userId === authorId);
  return [...new Set(assignments.map((row) => row.projectId))].map((projectId) => ({
    projectId,
    projectName: projectId,
    trafficLight: null,
    ownedStages: assignments
      .filter((row) => row.projectId === projectId)
      .map((row) => {
        const stage = SEED_STAGES.find((entry) => entry.id === row.stageId);
        if (!stage) throw new Error(`Missing seeded stage ${row.stageId}`);
        return {
          stageId: row.stageId,
          stageName: stage.name,
          sortOrder: stage.sortOrder,
        };
      }),
  }));
};

export type StoredRow = Record<string, unknown>;

export const isRow = (value: unknown): value is StoredRow =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export interface ComposedTables {
  reportSection: Map<string, StoredRow>;
  stageAssignment: Map<string, StoredRow>;
  projectStatus: Map<string, StoredRow>;
  stageStatus: Map<string, StoredRow>;
  item: Map<string, StoredRow>;
  risk: Map<string, StoredRow>;
  decision: Map<string, StoredRow>;
}

export interface ComposedStore {
  tables: ComposedTables;
  stageWrites: StoredRow[];
  prisma: PrismaClient<Prisma.PrismaClientOptions, never>;
}

// Only ordinary delegates and the declared FK ON UPDATE CASCADE are modeled.
// Ownership and cleanup predicates come exclusively from the real writers.
export function composedStore(): ComposedStore {
  const tables = {
    reportSection: new Map<string, StoredRow>(),
    stageAssignment: new Map<string, StoredRow>(),
    projectStatus: new Map<string, StoredRow>(),
    stageStatus: new Map<string, StoredRow>(),
    item: new Map<string, StoredRow>(),
    risk: new Map<string, StoredRow>(),
    decision: new Map<string, StoredRow>(),
  };
  const stageWrites: StoredRow[] = [];
  const matches = (row: StoredRow, where: StoredRow): boolean =>
    Object.entries(where).every(([field, value]) => {
      if (field === "OR")
        return (
          Array.isArray(value) &&
          value.some((clause: unknown) => isRow(clause) && matches(row, clause))
        );
      if (isRow(value) && "not" in value) return row[field] !== value.not;
      return row[field] === value;
    });
  const cascadeSection = (previousId: unknown, nextId: unknown) => {
    for (const table of [
      tables.stageStatus,
      tables.projectStatus,
      tables.item,
      tables.risk,
      tables.decision,
    ]) {
      for (const [id, row] of [...table].filter(
        ([, entry]) => entry.reportSectionId === previousId,
      )) {
        table.set(id, { ...row, reportSectionId: nextId });
      }
    }
  };
  const delegate = (name: keyof typeof tables) => {
    const rows = tables[name];
    const put = (row: StoredRow) => {
      rows.set(String(row.id), row);
      return row;
    };
    return {
      create: ({ data }: { data: StoredRow }) => Promise.resolve(put(data)),
      createMany: ({ data }: { data: readonly StoredRow[] }) => {
        for (const row of data) put(row);
        return Promise.resolve({ count: data.length });
      },
      findUnique: ({ where }: { where: StoredRow }) => {
        const natural = Object.values(where)[0];
        const selector = isRow(natural) ? natural : where;
        return Promise.resolve([...rows.values()].find((row) => matches(row, selector)) ?? null);
      },
      findMany: () => Promise.resolve([...rows.values()]),
      upsert: ({
        where,
        create,
        update,
      }: {
        where: StoredRow;
        create: StoredRow;
        update: StoredRow;
      }) => {
        const natural = Object.values(where)[0];
        const selector = isRow(natural) ? natural : where;
        const existing = [...rows.values()].find((row) => matches(row, selector));
        const supplied = Object.fromEntries(
          Object.entries(update).filter(([, value]) => value !== undefined),
        );
        const persisted = existing ? { ...existing, ...supplied } : create;
        if (existing && existing.id !== persisted.id) {
          rows.delete(String(existing.id));
          if (name === "reportSection") {
            cascadeSection(existing.id, persisted.id);
          }
        }
        put(persisted);
        if (name === "stageStatus") stageWrites.push(persisted);
        return Promise.resolve(persisted);
      },
      update: ({ where, data }: { where: StoredRow; data: StoredRow }) => {
        const existing = [...rows.values()].find((row) => matches(row, where));
        return Promise.resolve(existing ? put({ ...existing, ...data }) : null);
      },
      updateMany: ({ where, data }: { where: StoredRow; data: StoredRow }) => {
        const selected = [...rows.values()].filter((row) => matches(row, where));
        for (const row of selected) put({ ...row, ...data });
        return Promise.resolve({ count: selected.length });
      },
      deleteMany: ({ where }: { where: StoredRow }) => {
        const selected = [...rows.values()].filter((row) => matches(row, where));
        for (const row of selected) rows.delete(String(row.id));
        return Promise.resolve({ count: selected.length });
      },
    };
  };
  const prisma = Object.fromEntries(
    Object.keys(tables).map((name) => [name, delegate(name as keyof typeof tables)]),
  ) as unknown as PrismaClient;
  return { tables, stageWrites, prisma };
}

export const foreignStatuses = (store: ComposedStore): StoredRow[] =>
  [...store.tables.stageStatus.values()].filter((status) => {
    const section = store.tables.reportSection.get(String(status.reportSectionId));
    return ![...store.tables.stageAssignment.values()].some(
      (assignment) =>
        assignment.projectId === status.projectId &&
        assignment.stageId === status.stageId &&
        assignment.userId === section?.authorId,
    );
  });
