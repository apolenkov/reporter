import type { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";
import type { FeedbackAccess } from "../agentation/product-feedback.repository.js";
import {
  mapAnnotation,
  mapEvent,
  type MappedAgentationAnnotation,
  type MappedAgentationEvent,
  type MappedAgentationSession,
  mapSession,
} from "../agentation-mappers.js";
import { THREAD_MESSAGES_INCLUDE } from "./agentation.repository.helpers.js";
import { annotationScope, sessionScope } from "./agentation-scope.js";

export interface DeletionRange {
  readonly after: bigint;
  readonly through: bigint;
  readonly limit: number;
}

const MAX_EVENT_BATCH = 500;

interface EventFilter {
  readonly sessionId?: string | undefined;
  readonly limit?: number;
}

export class AgentationReadRepository {
  constructor(protected readonly prisma: PrismaService) {}

  async deletionEvents(
    access: FeedbackAccess,
    sessionId: string,
    query: DeletionRange,
  ): Promise<MappedAgentationEvent[]> {
    const { after, through, limit } = query;
    const rows = await this.prisma.agentationEvent.findMany({
      where: {
        sessionId,
        session: sessionScope(access),
        sequence: { gt: after, lte: through },
        type: "annotation.updated",
        payload: { path: ["deleted"], equals: true },
      },
      orderBy: { sequence: "asc" },
      take: limit,
    });
    return rows.map(mapEvent);
  }

  async latestEventSequence(access: FeedbackAccess, sessionId?: string): Promise<bigint> {
    const result = await this.prisma.agentationEvent.aggregate({
      where: {
        ...(sessionId ? { sessionId } : {}),
        session: sessionScope(access),
      },
      _max: { sequence: true },
    });
    return result._max.sequence ?? BigInt(0);
  }

  async events(
    access: FeedbackAccess,
    after: bigint,
    filter: EventFilter = {},
  ): Promise<MappedAgentationEvent[]> {
    const { sessionId, limit = MAX_EVENT_BATCH } = filter;
    const rows = await this.prisma.agentationEvent.findMany({
      where: {
        sequence: { gt: after },
        ...(sessionId ? { sessionId } : {}),
        session: sessionScope(access),
      },
      orderBy: { sequence: "asc" },
      take: Math.min(MAX_EVENT_BATCH, Math.max(1, Math.trunc(limit))),
    });
    return rows.map(mapEvent);
  }

  async listSessions(access: FeedbackAccess): Promise<MappedAgentationSession[]> {
    const rows = await this.prisma.agentationSession.findMany({
      where: sessionScope(access),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    return rows.map(mapSession);
  }

  async getSession(access: FeedbackAccess, id: string): Promise<MappedAgentationSession | null> {
    const row = await this.prisma.agentationSession.findFirst({
      where: { id, ...sessionScope(access) },
      include: {
        annotations: {
          // Ingress admits equal client timestamps; the server ID fixes their order.
          orderBy: [{ timestamp: "asc" }, { id: "asc" }],
          include: THREAD_MESSAGES_INCLUDE,
        },
      },
    });
    return row ? mapSession(row) : null;
  }

  async getAnnotation(
    access: FeedbackAccess,
    id: string,
  ): Promise<MappedAgentationAnnotation | null> {
    const row = await this.prisma.agentationAnnotation.findFirst({
      where: { id, ...annotationScope(access) },
      include: THREAD_MESSAGES_INCLUDE,
    });
    return row ? mapAnnotation(row) : null;
  }

  async pending(access: FeedbackAccess, sessionId?: string): Promise<MappedAgentationAnnotation[]> {
    const rows = await this.prisma.agentationAnnotation.findMany({
      where: {
        status: "pending",
        ...(sessionId ? { sessionId } : {}),
        ...annotationScope(access),
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      include: THREAD_MESSAGES_INCLUDE,
    });
    return rows.map(mapAnnotation);
  }
}
