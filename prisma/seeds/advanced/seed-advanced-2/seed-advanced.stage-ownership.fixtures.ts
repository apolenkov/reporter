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
function captureAssignments(rows: Prisma.StageAssignmentCreateManyInput[]): {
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

type DemoRows = Omit<DemoCapture, "prisma">;

// Capture the real phase writers at their Prisma boundary without a database.
function captureDemoClient({ sections, assignments, items, risks, decisions }: DemoRows) {
  const noop = () => Promise.resolve(null);
  const noopMany = () => Promise.resolve({ count: 0 });
  return {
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
}

export function captureDemo(): DemoCapture {
  const rows: DemoRows = {
    sections: [],
    assignments: [],
    items: [],
    risks: [],
    decisions: [],
  };
  return { prisma: captureDemoClient(rows), ...rows };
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

const isRow = (value: unknown): value is StoredRow =>
  value !== null && typeof value === "object" && !Array.isArray(value);

interface ComposedTables {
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

type Rows = Map<string, StoredRow>;

function matchesCondition(row: StoredRow, [field, value]: [string, unknown]): boolean {
  if (field === "OR")
    return (
      Array.isArray(value) &&
      value.some((clause: unknown) => isRow(clause) && matchesWhere(row, clause))
    );
  if (isRow(value) && "not" in value) return row[field] !== value.not;
  return row[field] === value;
}

function matchesWhere(row: StoredRow, where: StoredRow): boolean {
  return Object.entries(where).every((condition) => matchesCondition(row, condition));
}

// A compound unique selector arrives wrapped in its constraint name.
function uniqueSelector(where: StoredRow): StoredRow {
  const natural = Object.values(where)[0];
  return isRow(natural) ? natural : where;
}

const findRow = (rows: Rows, where: StoredRow): StoredRow | undefined =>
  [...rows.values()].find((row) => matchesWhere(row, where));

const selectRows = (rows: Rows, where: StoredRow): StoredRow[] =>
  [...rows.values()].filter((row) => matchesWhere(row, where));

const putRow = (rows: Rows, row: StoredRow): StoredRow => {
  rows.set(String(row.id), row);
  return row;
};

interface IdChange {
  readonly previousId: unknown;
  readonly nextId: unknown;
}

function cascadeSection(tables: ComposedTables, { previousId, nextId }: IdChange): void {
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
}

function dropReplacedRow(tables: ComposedTables, name: keyof ComposedTables, change: IdChange) {
  tables[name].delete(String(change.previousId));
  if (name === "reportSection") {
    cascadeSection(tables, change);
  }
}

interface UpsertQuery {
  where: StoredRow;
  create: StoredRow;
  update: StoredRow;
}

type StoreRows = Pick<ComposedStore, "tables" | "stageWrites">;

function upsertRow(
  { tables, stageWrites }: StoreRows,
  name: keyof ComposedTables,
  { where, create, update }: UpsertQuery,
): StoredRow {
  const existing = findRow(tables[name], uniqueSelector(where));
  const supplied = Object.fromEntries(
    Object.entries(update).filter(([, value]) => value !== undefined),
  );
  const persisted = existing ? { ...existing, ...supplied } : create;
  if (existing && existing.id !== persisted.id) {
    dropReplacedRow(tables, name, { previousId: existing.id, nextId: persisted.id });
  }
  putRow(tables[name], persisted);
  if (name === "stageStatus") stageWrites.push(persisted);
  return persisted;
}

const createDelegate = (rows: Rows) => ({
  create: ({ data }: { data: StoredRow }) => Promise.resolve(putRow(rows, data)),
  createMany: ({ data }: { data: readonly StoredRow[] }) => {
    for (const row of data) putRow(rows, row);
    return Promise.resolve({ count: data.length });
  },
});

const findDelegate = (rows: Rows) => ({
  findUnique: ({ where }: { where: StoredRow }) =>
    Promise.resolve(findRow(rows, uniqueSelector(where)) ?? null),
  findMany: () => Promise.resolve([...rows.values()]),
});

const changeDelegate = (rows: Rows) => ({
  update: ({ where, data }: { where: StoredRow; data: StoredRow }) => {
    const existing = findRow(rows, where);
    return Promise.resolve(existing ? putRow(rows, { ...existing, ...data }) : null);
  },
  updateMany: ({ where, data }: { where: StoredRow; data: StoredRow }) => {
    const selected = selectRows(rows, where);
    for (const row of selected) putRow(rows, { ...row, ...data });
    return Promise.resolve({ count: selected.length });
  },
  deleteMany: ({ where }: { where: StoredRow }) => {
    const selected = selectRows(rows, where);
    for (const row of selected) rows.delete(String(row.id));
    return Promise.resolve({ count: selected.length });
  },
});

const tableDelegate = (store: StoreRows, name: keyof ComposedTables) => ({
  ...createDelegate(store.tables[name]),
  ...findDelegate(store.tables[name]),
  ...changeDelegate(store.tables[name]),
  upsert: (query: UpsertQuery) => Promise.resolve(upsertRow(store, name, query)),
});

const emptyTables = (): ComposedTables => ({
  reportSection: new Map<string, StoredRow>(),
  stageAssignment: new Map<string, StoredRow>(),
  projectStatus: new Map<string, StoredRow>(),
  stageStatus: new Map<string, StoredRow>(),
  item: new Map<string, StoredRow>(),
  risk: new Map<string, StoredRow>(),
  decision: new Map<string, StoredRow>(),
});

// Only ordinary delegates and the declared FK ON UPDATE CASCADE are modeled.
// Ownership and cleanup predicates come exclusively from the real writers.
export function composedStore(): ComposedStore {
  const tables = emptyTables();
  const stageWrites: StoredRow[] = [];
  const prisma = Object.fromEntries(
    Object.keys(tables).map((name) => [
      name,
      tableDelegate({ tables, stageWrites }, name as keyof ComposedTables),
    ]),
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
