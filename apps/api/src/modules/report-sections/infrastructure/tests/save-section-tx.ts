// Transaction double for the save-section suites: every statement the save
// transaction issues, observable and overridable per test.
import { type Mock, vi } from "vitest";

import type { FabricatedRow } from "./report-sections-prisma-harness";

export interface LifecycleGateRow {
  status: string;
  periodState: string;
  periodStatus: string;
  archived: boolean;
  autoPublished: boolean;
  autoArchived: boolean;
  publishedAt: Date | null;
  publishedById: string | null;
  reopenedAt: Date | null;
}

interface PublishedLineageDocumentRow {
  recordType: "item" | "decision";
  stableId: string;
}

export const OPEN_LIFECYCLE_ROW: LifecycleGateRow = {
  status: "draft",
  periodState: "open",
  periodStatus: "open",
  archived: false,
  autoPublished: false,
  autoArchived: false,
  publishedAt: null,
  publishedById: null,
  reopenedAt: null,
};

// The stored identity and details the incomplete-record guard reads back.
export interface StoredDetailRow {
  stableId: string;
  impact?: string | null;
  mitigation?: string | null;
}

type CountResult = Promise<{ count: number }>;

interface SaveSectionTx {
  $executeRaw: Mock<() => Promise<number>>;
  $queryRaw: Mock<() => Promise<LifecycleGateRow[]>>;
  reportSection: {
    updateMany: Mock<() => Promise<{ count: number }>>;
    findUnique: Mock<() => Promise<FabricatedRow | null>>;
  };
  projectStatus: {
    deleteMany: Mock<() => CountResult>;
    createMany: Mock<() => CountResult>;
  };
  stageStatus: {
    deleteMany: Mock<() => CountResult>;
    createMany: Mock<() => CountResult>;
  };
  activityStatus: {
    deleteMany: Mock<() => CountResult>;
    createMany: Mock<() => CountResult>;
  };
  item: {
    findMany: Mock<() => Promise<unknown[]>>;
    deleteMany: Mock<() => CountResult>;
    createMany: Mock<() => CountResult>;
  };
  risk: {
    findMany: Mock<() => Promise<StoredDetailRow[]>>;
    deleteMany: Mock<() => CountResult>;
    createMany: Mock<() => CountResult>;
  };
  decision: {
    findMany: Mock<() => Promise<StoredDetailRow[]>>;
    deleteMany: Mock<() => CountResult>;
    createMany: Mock<() => CountResult>;
  };
  report: {
    findMany: Mock<() => Promise<unknown[]>>;
    findUnique: Mock<() => Promise<{ deadline: Date | null }>>;
  };
  publishedSearchDocument: {
    findMany: Mock<() => Promise<PublishedLineageDocumentRow[]>>;
  };
  recordComment: {
    findMany: Mock<() => Promise<unknown[]>>;
    createMany: Mock<() => CountResult>;
  };
}

function makeSectionDouble(
  updateCount: number,
  reReadResult: FabricatedRow | null,
): SaveSectionTx["reportSection"] {
  return {
    updateMany: vi.fn(() => Promise.resolve({ count: updateCount })),
    // The re-read happens INSIDE the transaction (on `tx`, not the outer
    // `prisma` client) — it carries the row's NEW version, so the returned
    // model reflects this fresh fetch rather than the stale input.
    findUnique: vi.fn(() => Promise.resolve(reReadResult)),
  };
}

type StatusDoubles = Pick<SaveSectionTx, "projectStatus" | "stageStatus" | "activityStatus">;

function makeStatusDoubles(noop: Mock<() => CountResult>): StatusDoubles {
  return {
    projectStatus: {
      deleteMany: vi.fn(() => Promise.resolve({ count: 0 })),
      createMany: vi.fn(() => Promise.resolve({ count: 0 })),
    },
    stageStatus: { deleteMany: noop, createMany: noop },
    activityStatus: {
      deleteMany: vi.fn(() => Promise.resolve({ count: 0 })),
      createMany: vi.fn(() => Promise.resolve({ count: 0 })),
    },
  };
}

type RecordDoubles = Pick<SaveSectionTx, "item" | "risk" | "decision">;

function makeRecordDoubles(noop: Mock<() => CountResult>): RecordDoubles {
  return {
    item: {
      findMany: vi.fn(() => Promise.resolve([])),
      deleteMany: vi.fn(() => Promise.resolve({ count: 0 })),
      createMany: noop,
    },
    risk: {
      findMany: vi.fn((): Promise<StoredDetailRow[]> => Promise.resolve([])),
      deleteMany: noop,
      createMany: noop,
    },
    decision: {
      findMany: vi.fn((): Promise<StoredDetailRow[]> => Promise.resolve([])),
      deleteMany: noop,
      createMany: noop,
    },
  };
}

type ReportDoubles = Pick<SaveSectionTx, "report" | "publishedSearchDocument" | "recordComment">;

function makeReportDoubles(noop: Mock<() => CountResult>): ReportDoubles {
  return {
    report: {
      findMany: vi.fn(() => Promise.resolve([])),
      findUnique: vi.fn(() => Promise.resolve({ deadline: null })),
    },
    publishedSearchDocument: {
      findMany: vi.fn((): Promise<PublishedLineageDocumentRow[]> => Promise.resolve([])),
    },
    // No comments → re-insert skipped (no findMany stubs needed).
    recordComment: {
      findMany: vi.fn(() => Promise.resolve([])),
      createMany: noop,
    },
  };
}

export function makeSaveTx(
  updateCount: number,
  reReadResult: FabricatedRow | null,
  lifecycleRows: LifecycleGateRow[] = [OPEN_LIFECYCLE_ROW],
): SaveSectionTx {
  const noop = vi.fn(() => Promise.resolve({ count: 0 }));
  return {
    // The publish/save row lock (SELECT ... FOR UPDATE on the parent
    // report) runs before the version compare-and-set; an open period lets
    // these characterizations exercise the version lock itself.
    // The canonical status-graph advisory lock is part of every save
    // transaction and must remain observable in this harness.
    $executeRaw: vi.fn(() => Promise.resolve(0)),
    $queryRaw: vi.fn<() => Promise<LifecycleGateRow[]>>(() => Promise.resolve(lifecycleRows)),
    reportSection: makeSectionDouble(updateCount, reReadResult),
    ...makeStatusDoubles(noop),
    ...makeRecordDoubles(noop),
    ...makeReportDoubles(noop),
  };
}
