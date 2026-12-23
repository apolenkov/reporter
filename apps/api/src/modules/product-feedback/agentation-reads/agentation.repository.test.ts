import type { AgentationAnnotationCreate } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import { AgentationPrismaRepository } from "../agentation/agentation.repository";
import type { FeedbackAccess } from "../agentation/product-feedback.repository";

const leadA: FeedbackAccess = {
  userId: "lead-a",
  role: "lead",
  name: "Lead A",
  email: "lead-a@example.test",
  reportingGroupId: "group-a",
};
const leadB: FeedbackAccess = {
  userId: "lead-b",
  role: "lead",
  name: "Lead B",
  email: "lead-b@example.test",
  reportingGroupId: "group-b",
};

const annotationInput: AgentationAnnotationCreate = {
  id: "client-annotation-1",
  x: 10,
  y: 20,
  comment: "Move this button",
  element: "button",
  elementPath: "main > button",
  timestamp: 1_700_000_000_000,
  kind: "placement",
  placement: {
    componentType: "Button",
    width: 100,
    height: 40,
    scrollY: 0,
    text: "Save",
  },
  rearrange: {
    selector: ".save",
    label: "Save",
    tagName: "BUTTON",
    originalRect: { x: 0, y: 0, width: 100, height: 40 },
    currentRect: { x: 10, y: 20, width: 100, height: 40 },
  },
};

function annotationRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "annotation-1",
    clientId: annotationInput.id,
    sessionId: "session-1",
    x: annotationInput.x,
    y: annotationInput.y,
    comment: annotationInput.comment,
    element: annotationInput.element,
    elementPath: annotationInput.elementPath,
    timestamp: BigInt(annotationInput.timestamp),
    selectedText: null,
    boundingBox: null,
    nearbyText: null,
    cssClasses: null,
    nearbyElements: null,
    computedStyles: null,
    fullPath: null,
    accessibility: null,
    isMultiSelect: false,
    isFixed: false,
    reactComponents: null,
    sourceFile: null,
    drawingIndex: null,
    elementBoundingBoxes: null,
    placement: annotationInput.placement,
    rearrange: annotationInput.rearrange,
    url: "/report",
    kind: "placement",
    intent: null,
    severity: null,
    status: "pending",
    threadMessages: [],
    authorUserId: leadA.userId,
    authorReportingGroupId: leadA.reportingGroupId,
    authorRole: leadA.role,
    authorName: leadA.name,
    authorEmail: leadA.email,
    createdAt: new Date("2026-09-04T10:00:00.000Z"),
    updatedAt: new Date("2026-09-04T10:00:00.000Z"),
    resolvedAt: null,
    resolvedBy: null,
    ...overrides,
  };
}

function sessionRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "session-1",
    url: "/report",
    projectId: "weekly-report",
    metadata: null,
    status: "active",
    createdAt: new Date("2026-09-04T10:00:00.000Z"),
    updatedAt: new Date("2026-09-04T10:00:00.000Z"),
    annotations: [],
    ...overrides,
  };
}

function transactionPrisma(tx: Record<string, unknown>): PrismaService {
  return {
    $transaction: vi.fn((callback: (value: unknown) => unknown) => callback(tx)),
  } as unknown as PrismaService;
}

describe("AgentationPrismaRepository", () => {
  it("persists placement and rearrange payloads with the annotation", async () => {
    const created = annotationRow();
    const upsert = vi.fn().mockResolvedValue(created);
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([{ id: "session-1" }]),
      agentationSession: {
        findFirst: vi.fn().mockResolvedValue(sessionRow()),
      },
      agentationAnnotation: {
        upsert,
        findFirst: vi.fn().mockResolvedValue(null),
      },
      agentationEvent: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({}),
      },
    };

    const result = await new AgentationPrismaRepository(transactionPrisma(tx)).addAnnotation(
      leadA,
      "session-1",
      annotationInput,
    );

    expect(result).toMatchObject({
      kind: "placement",
      placement: annotationInput.placement,
      rearrange: annotationInput.rearrange,
    });
    expect(upsert).toHaveBeenCalled();
  });

  it("does not recreate an annotation retained in the deletion tombstone", async () => {
    const upsert = vi.fn();
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([{ id: "session-1" }]),
      agentationSession: {
        findFirst: vi.fn().mockResolvedValue(sessionRow()),
      },
      agentationAnnotation: { upsert },
      agentationEvent: {
        findFirst: vi.fn().mockResolvedValue({
          annotationId: "deleted-annotation-1",
          createdAt: new Date("2026-09-04T11:00:00.000Z"),
        }),
        create: vi.fn(),
      },
    };

    const result = await new AgentationPrismaRepository(transactionPrisma(tx)).addAnnotation(
      leadA,
      "session-1",
      annotationInput,
    );

    expect(result).toMatchObject({
      id: "deleted-annotation-1",
      clientId: annotationInput.id,
      status: "dismissed",
      resolvedAt: "2026-09-04T11:00:00.000Z",
    });
    expect(upsert).not.toHaveBeenCalled();
    expect(tx.agentationEvent.create).not.toHaveBeenCalled();
  });

  describe("thread message limit", () => {
    const limitedTx = (messageCount: number) => {
      const current = annotationRow();
      return {
        $queryRaw: vi.fn().mockResolvedValue([{ id: "annotation-1" }]),
        agentationAnnotation: {
          findFirst: vi.fn().mockResolvedValue(current),
          findUnique: vi.fn().mockResolvedValue(current),
        },
        agentationThreadMessage: {
          count: vi.fn().mockResolvedValue(messageCount),
          create: vi.fn().mockResolvedValue({
            id: "thread-1",
            role: "human",
            content: "Reply",
            timestamp: 1_700_000_000_001n,
          }),
        },
        agentationEvent: { create: vi.fn().mockResolvedValue({}) },
      };
    };

    it("rejects a reply that would take the reserved dismissal slot, before persisting", async () => {
      const tx = limitedTx(49);
      const repository = new AgentationPrismaRepository(transactionPrisma(tx));

      await expect(
        repository.addThreadMessage(leadA, "annotation-1", {
          input: { content: "Reply" },
        }),
      ).rejects.toMatchObject({ code: "STORE_LIMIT" });
      expect(tx.agentationThreadMessage.create).not.toHaveBeenCalled();
      expect(tx.agentationEvent.create).not.toHaveBeenCalled();
    });

    it("still accepts the last reply below the reserved slot", async () => {
      const tx = limitedTx(48);
      const repository = new AgentationPrismaRepository(transactionPrisma(tx));

      await repository.addThreadMessage(leadA, "annotation-1", {
        input: { content: "Reply" },
      });

      expect(tx.agentationThreadMessage.create).toHaveBeenCalledTimes(1);
      expect(tx.agentationEvent.create).toHaveBeenCalledTimes(1);
    });
  });

  it("appends thread messages and audits an agent action", async () => {
    const current = annotationRow();
    const threadMessage = {
      id: "thread-1",
      role: "agent",
      content: "Implemented",
      timestamp: 1_700_000_000_001n,
    };
    const withThread = annotationRow({ threadMessages: [threadMessage] });
    const eventCreate = vi.fn().mockResolvedValue({});
    const tx = {
      $queryRaw: vi.fn().mockResolvedValue([{ id: "annotation-1" }]),
      agentationAnnotation: {
        findFirst: vi.fn().mockResolvedValue(current),
        findUnique: vi.fn().mockResolvedValue(withThread),
      },
      agentationThreadMessage: {
        count: vi.fn().mockResolvedValue(0),
        create: vi.fn().mockResolvedValue(threadMessage),
      },
      agentationSession: {
        findFirst: vi.fn().mockResolvedValue(sessionRow({ annotations: [current] })),
      },
      agentationEvent: { create: eventCreate },
    };
    const repository = new AgentationPrismaRepository(transactionPrisma(tx));

    const replied = await repository.addThreadMessage(leadA, "annotation-1", {
      input: { content: "Implemented" },
      role: "agent",
    });
    const count = await repository.action(leadA, "session-1", {
      input: { output: "Review these annotations" },
      role: "agent",
    });

    expect(replied?.thread).toEqual([
      expect.objectContaining({ role: "agent", content: "Implemented" }),
    ]);
    expect(count).toBe(1);
    // This query contract supplies stable persisted thread ties; native SQL is separate acceptance.
    expect(tx.agentationAnnotation.findUnique).toHaveBeenCalledWith({
      where: { id: "annotation-1" },
      include: {
        session: true,
        threadMessages: { orderBy: [{ timestamp: "asc" }, { id: "asc" }] },
      },
    });
    expect(tx.agentationSession.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        include: {
          annotations: {
            include: {
              threadMessages: {
                orderBy: [{ timestamp: "asc" }, { id: "asc" }],
              },
            },
          },
        },
      }),
    );

    expect(eventCreate).toHaveBeenCalledTimes(2);
    expect(eventCreate.mock.calls[0]?.[0]).toMatchObject({
      data: { type: "thread.message", annotationId: "annotation-1" },
    });
    expect(eventCreate.mock.calls[1]?.[0]).toMatchObject({
      data: { type: "action.requested", sessionId: "session-1" },
    });
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.agentationThreadMessage.create.mock.invocationCallOrder[0] ?? 0,
    );
  });

  it("applies immutable user and reporting-group scope to reads", async () => {
    const findSessions = vi.fn().mockResolvedValue([]);
    const findPending = vi.fn().mockResolvedValue([]);
    const prisma = {
      agentationSession: { findMany: findSessions },
      agentationAnnotation: { findMany: findPending },
    } as unknown as PrismaService;
    const repository = new AgentationPrismaRepository(prisma);

    await repository.listSessions(leadA);
    await repository.pending(leadB);

    expect(findSessions.mock.calls[0]?.[0]).toMatchObject({
      where: {
        projectId: "weekly-report",
        authorUserId: "lead-a",
      },
    });
    expect(findPending.mock.calls[0]?.[0]).toMatchObject({
      where: {
        status: "pending",
        session: { projectId: "weekly-report" },
        authorUserId: "lead-b",
      },
    });
    expect(findSessions.mock.calls[0]?.[0]).not.toMatchObject({
      where: { authorReportingGroupId: "group-b" },
    });
  });

  it("uses group scope for a head without exposing another group", async () => {
    const findPending = vi.fn().mockResolvedValue([]);
    const prisma = {
      agentationAnnotation: { findMany: findPending },
    } as unknown as PrismaService;
    const headA: FeedbackAccess = { ...leadA, role: "head" };

    await new AgentationPrismaRepository(prisma).pending(headA);

    expect(findPending.mock.calls[0]?.[0]).toMatchObject({
      where: {
        session: { projectId: "weekly-report" },
        OR: [{ authorUserId: "lead-a" }, { authorReportingGroupId: "group-a" }],
      },
    });
    expect(findPending.mock.calls[0]?.[0]).not.toMatchObject({
      where: { authorReportingGroupId: "group-b" },
    });
  });

  function updateTx(current: Record<string, unknown> | null) {
    const update = vi.fn().mockResolvedValue(current ?? {});
    const tx = {
      agentationAnnotation: {
        findFirst: vi.fn().mockResolvedValue(current),
        update,
      },
      agentationEvent: { create: vi.fn().mockResolvedValue({}) },
    };
    return { tx, update };
  }

  const headOfGroupA: FeedbackAccess = {
    ...leadA,
    userId: "head-1",
    role: "head",
  };

  it("lets an in-scope head patch moderation fields on a foreign annotation", async () => {
    const { tx, update } = updateTx(annotationRow());

    const result = await new AgentationPrismaRepository(transactionPrisma(tx)).updateAnnotation(
      headOfGroupA,
      "annotation-1",
      { patch: { status: "acknowledged" } },
    );

    expect(tx.agentationAnnotation.findFirst.mock.calls[0]?.[0]).not.toMatchObject({
      where: { authorUserId: "head-1" },
    });
    expect(update).toHaveBeenCalled();
    expect(result).not.toBeNull();
  });

  it("scopes a lead lifecycle patch out before writing the annotation", async () => {
    const { tx, update } = updateTx(annotationRow());
    tx.agentationAnnotation.findFirst.mockResolvedValue(null);

    const result = await new AgentationPrismaRepository(transactionPrisma(tx)).updateAnnotation(
      leadA,
      "annotation-1",
      { patch: { status: "resolved" } },
    );

    expect(result).toBeNull();
    const query: unknown = tx.agentationAnnotation.findFirst.mock.calls[0]?.[0];
    expect(query).toMatchObject({ where: { id: { in: [] } } });
    expect(update).not.toHaveBeenCalled();
    expect(tx.agentationEvent.create).not.toHaveBeenCalled();
  });

  it("allows the upstream agent principal to update lifecycle status", async () => {
    const { tx, update } = updateTx(annotationRow());

    const result = await new AgentationPrismaRepository(transactionPrisma(tx)).updateAnnotation(
      leadA,
      "annotation-1",
      { patch: { status: "acknowledged" }, role: "agent" },
    );

    expect(result).not.toBeNull();
    expect(update.mock.calls[0]?.[0]).toMatchObject({
      data: { status: "acknowledged" },
    });
  });

  it("keeps native author delete as a non-destructive dismissal", async () => {
    const { tx, update } = updateTx(annotationRow());

    const result = await new AgentationPrismaRepository(transactionPrisma(tx)).updateAnnotation(
      leadA,
      "annotation-1",
      { patch: { status: "dismissed" }, role: "human", source: "native-delete" },
    );

    expect(result).not.toBeNull();
    expect(update.mock.calls[0]?.[0]).toMatchObject({
      data: { status: "dismissed" },
    });
  });

  it("does not let a reviewer use native delete to dismiss another author's row", async () => {
    const { tx, update } = updateTx(null);

    const result = await new AgentationPrismaRepository(transactionPrisma(tx)).updateAnnotation(
      headOfGroupA,
      "annotation-1",
      { patch: { status: "dismissed" }, role: "human", source: "native-delete" },
    );

    expect(result).toBeNull();
    const query: unknown = tx.agentationAnnotation.findFirst.mock.calls[0]?.[0];
    expect(query).toMatchObject({ where: { authorUserId: "head-1" } });
    expect(update).not.toHaveBeenCalled();
  });

  it("rejects an in-scope head patching comment on a foreign annotation", async () => {
    const { tx, update } = updateTx(null);

    const result = await new AgentationPrismaRepository(transactionPrisma(tx)).updateAnnotation(
      headOfGroupA,
      "annotation-1",
      { patch: { comment: "edited" } },
    );

    expect(tx.agentationAnnotation.findFirst.mock.calls[0]?.[0]).toMatchObject({
      where: { authorUserId: "head-1" },
    });
    expect(update).not.toHaveBeenCalled();
    expect(result).toBeNull();
  });

  it("lets the author patch comment on their own annotation", async () => {
    const { tx, update } = updateTx(annotationRow());

    const result = await new AgentationPrismaRepository(transactionPrisma(tx)).updateAnnotation(
      leadA,
      "annotation-1",
      { patch: { comment: "reworded" } },
    );

    expect(update).toHaveBeenCalled();
    expect(result).not.toBeNull();
  });

  it("rejects an admin patching intent on a foreign annotation", async () => {
    const admin: FeedbackAccess = {
      ...leadB,
      userId: "admin-1",
      role: "admin",
      reportingGroupId: undefined,
    };
    const { tx, update } = updateTx(null);

    const result = await new AgentationPrismaRepository(transactionPrisma(tx)).updateAnnotation(
      admin,
      "annotation-1",
      { patch: { intent: "fix" } },
    );

    expect(tx.agentationAnnotation.findFirst.mock.calls[0]?.[0]).toMatchObject({
      where: { authorUserId: "admin-1" },
    });
    expect(update).not.toHaveBeenCalled();
    expect(result).toBeNull();
  });
});
