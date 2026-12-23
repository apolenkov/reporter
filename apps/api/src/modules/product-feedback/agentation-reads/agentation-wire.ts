import {
  agentationActionSchema,
  agentationAnnotationCreateSchema,
  agentationAnnotationPatchSchema,
  agentationSessionCreateSchema,
  agentationThreadSchema,
  normalizeAgentationPath,
  type UserSession,
} from "@weeklyreport/shared";
import type { Request, Response } from "express";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";
import type { AppLogger } from "../../../lib/logger/logger.js";
import {
  AgentationPrismaRepository,
  type AgentationRole,
} from "../agentation/agentation.repository.js";
import { feedbackAccessFromSession } from "../agentation/product-feedback.repository.js";
import {
  type AgentationSseOptions,
  type AgentationSseSource,
  getAgentationSseConnectionCounts,
  startAgentationSse,
} from "./agentation-sse.js";

const HTTP_OK = 200;
const HTTP_CREATED = 201;
const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_FORBIDDEN = 403;

interface AgentationRequestOptions {
  readonly actor?: AgentationRole;
  readonly isAgent?: boolean;
  readonly frontendOrigin?: string;
}
type ResolvedOptions = Required<Pick<AgentationRequestOptions, "actor" | "isAgent">> &
  Pick<AgentationRequestOptions, "frontendOrigin">;
type FeedbackAccess = ReturnType<typeof feedbackAccessFromSession>;

interface AgentationRequestDeps {
  readonly session: UserSession;
  readonly prisma: PrismaService;
  readonly logger: AppLogger;
  readonly options?: AgentationRequestOptions | AgentationRole;
}

interface AgentationRouteContext {
  readonly repo: AgentationPrismaRepository;
  readonly access: FeedbackAccess;
  readonly path: string;
  readonly options: ResolvedOptions;
}

interface StreamTarget {
  readonly context: AgentationRouteContext;
  readonly id: string | undefined;
}

interface ResourceTarget extends StreamTarget {
  readonly id: string;
}

function send(res: Response, status: number, body: unknown): void {
  res.status(status).json(body);
}
function missing(res: Response): true {
  send(res, HTTP_NOT_FOUND, { error: "Not found" });
  return true;
}
function sendFound(res: Response, row: unknown, status = HTTP_OK): true {
  if (!row) return missing(res);
  send(res, status, row);
  return true;
}
function resolveOptions(value: AgentationRequestOptions | AgentationRole): ResolvedOptions {
  if (typeof value === "string") return { actor: value, isAgent: value === "agent" };
  const isAgent = value.isAgent ?? value.actor === "agent";
  const resolved: ResolvedOptions = {
    actor: value.actor ?? (isAgent ? "agent" : "human"),
    isAgent,
  };
  return value.frontendOrigin ? { ...resolved, frontendOrigin: value.frontendOrigin } : resolved;
}
function requestsAgentSync(req: Request, options: ResolvedOptions): boolean {
  return options.isAgent && req.query.agent === "true";
}
function repositorySource(
  repo: AgentationPrismaRepository,
  access: FeedbackAccess,
): AgentationSseSource {
  return {
    loadEvents: (after, id) => repo.events(access, after, { sessionId: id }),
    loadPending: (id) => repo.pending(access, id),
    loadLatestSequence: (id) => repo.latestEventSequence(access, id),
    loadDeletionEvents: (id, range) => repo.deletionEvents(access, id, range),
  };
}
function streamOptions(
  req: Request,
  res: Response,
  { context: { repo, access, options }, id }: StreamTarget,
): AgentationSseOptions {
  return {
    req,
    res,
    agent: requestsAgentSync(req, options),
    allowGlobal: options.isAgent,
    source: repositorySource(repo, access),
    ...(id ? { scopedSessionId: id } : {}),
    ...(options.frontendOrigin ? { expectedFrontendOrigin: options.frontendOrigin } : {}),
  };
}
async function events(req: Request, res: Response, target: StreamTarget): Promise<true> {
  const { context, id } = target;
  if (!id && !context.options.isAgent) {
    send(res, HTTP_FORBIDDEN, {
      error: "Global Agentation stream is disabled.",
    });
    return true;
  }
  if (id && !(await context.repo.getSession(context.access, id))) return missing(res);
  await startAgentationSse(streamOptions(req, res, target));
  return true;
}
function statusReport(): Record<string, unknown> {
  return {
    mode: "postgres",
    webhooksConfigured: false,
    webhookCount: 0,
    ...getAgentationSseConnectionCounts(),
  };
}
function sendPending(res: Response, rows: readonly unknown[]): true {
  send(res, HTTP_OK, { count: rows.length, annotations: rows });
  return true;
}
async function collection(
  req: Request,
  res: Response,
  context: AgentationRouteContext,
): Promise<boolean> {
  const { repo, access, path } = context;
  switch (`${req.method} ${path}`) {
    case "GET /health":
      send(res, HTTP_OK, { status: "ok", mode: "postgres" });
      return true;
    case "GET /status":
      send(res, HTTP_OK, statusReport());
      return true;
    case "POST /sessions": {
      const input = agentationSessionCreateSchema.parse(req.body);
      send(res, HTTP_CREATED, await repo.createSession(access, input));
      return true;
    }
    case "GET /sessions":
      send(res, HTTP_OK, await repo.listSessions(access));
      return true;
    case "GET /pending":
      return sendPending(res, await repo.pending(access));
    case "GET /events":
      return events(req, res, { context, id: undefined });
    default:
      return false;
  }
}
async function sessionPending(res: Response, { context, id }: ResourceTarget): Promise<true> {
  const { repo, access } = context;
  if (!(await repo.getSession(access, id))) return missing(res);
  return sendPending(res, await repo.pending(access, id));
}
async function sessionAction(
  req: Request,
  res: Response,
  { context, id }: ResourceTarget,
): Promise<true> {
  const { repo, access, options } = context;
  const count = await repo.action(access, id, {
    input: agentationActionSchema.parse(req.body),
    role: options.actor,
  });
  if (count === null) return missing(res);
  const listeners = getAgentationSseConnectionCounts().agentListeners;
  send(res, HTTP_OK, {
    success: true,
    annotationCount: count,
    delivered: {
      sseListeners: listeners,
      webhooks: 0,
      total: listeners,
    },
  });
  return true;
}
async function sessionRoute(req: Request, res: Response, target: ResourceTarget): Promise<boolean> {
  const { context, id } = target;
  const { repo, access, path } = context;
  switch (`${req.method} ${path}`) {
    case `GET /sessions/${id}`:
      return sendFound(res, await repo.getSession(access, id));
    case `GET /sessions/${id}/pending`:
      return sessionPending(res, target);
    case `POST /sessions/${id}/annotations`: {
      const input = agentationAnnotationCreateSchema.parse(req.body);
      return sendFound(res, await repo.addAnnotation(access, id, input), HTTP_CREATED);
    }
    case `POST /sessions/${id}/action`:
      return sessionAction(req, res, target);
    case `GET /sessions/${id}/events`:
      return events(req, res, target);
    default:
      return false;
  }
}
async function dismissAnnotation(res: Response, { context, id }: ResourceTarget): Promise<true> {
  const { repo, access, options } = context;
  const row = await repo.updateAnnotation(access, id, {
    patch: { status: "dismissed" },
    role: options.actor,
    source: "native-delete",
  });
  if (!row) return missing(res);
  send(res, HTTP_OK, { deleted: true, annotationId: id });
  return true;
}
async function annotationRoute(
  req: Request,
  res: Response,
  target: ResourceTarget,
): Promise<boolean> {
  const { context, id } = target;
  const { repo, access, path, options } = context;
  switch (`${req.method} ${path}`) {
    case `GET /annotations/${id}`:
      return sendFound(res, await repo.getAnnotation(access, id));
    case `PATCH /annotations/${id}`:
      return patchAnnotation(req, res, target);
    case `DELETE /annotations/${id}`:
      return dismissAnnotation(res, target);
    case `POST /annotations/${id}/thread`: {
      const input = agentationThreadSchema.parse(req.body);
      const row = await repo.addThreadMessage(access, id, { input, role: options.actor });
      return sendFound(res, row, HTTP_CREATED);
    }
    default:
      return false;
  }
}

async function patchAnnotation(
  req: Request,
  res: Response,
  { context, id }: ResourceTarget,
): Promise<boolean> {
  const { repo, access, options } = context;
  const patch = agentationAnnotationPatchSchema.parse(req.body);
  if (options.actor === "human" && patch.status === "dismissed") {
    send(res, HTTP_BAD_REQUEST, { error: "dismiss_reason_required" });
    return true;
  }
  const row = await repo.updateAnnotation(access, id, { patch, role: options.actor });
  return sendFound(res, row);
}

async function dispatchRoute(
  req: Request,
  res: Response,
  context: AgentationRouteContext,
): Promise<boolean> {
  if (await collection(req, res, context)) return true;
  const sessionId = /^\/sessions\/([^/]+)(?:\/|$)/.exec(context.path)?.[1];
  if (sessionId && (await sessionRoute(req, res, { context, id: sessionId }))) return true;
  const annotationId = /^\/annotations\/([^/]+)(?:\/|$)/.exec(context.path)?.[1];
  return annotationId ? annotationRoute(req, res, { context, id: annotationId }) : false;
}

export async function executeAgentationRequest(
  req: Request,
  res: Response,
  { session, prisma, logger, options: actorOrOptions = "human" }: AgentationRequestDeps,
): Promise<boolean> {
  const options = resolveOptions(actorOrOptions);
  // The handler is mounted at /api/v1 for both /feedback and /agentation —
  // without this guard, un-prefixed paths like /api/v1/sessions would shadow
  // onto agentation handlers below.
  if (!/^\/agentation(?=\/|$)/.test(req.path)) return false;
  const path = req.path.replace(/^\/agentation(?=\/|$)/, "") || "/";
  res.setHeader("cache-control", "no-store");
  const repo = new AgentationPrismaRepository(prisma);
  const context: AgentationRouteContext = {
    repo,
    access: feedbackAccessFromSession(session),
    path,
    options,
  };
  if (await dispatchRoute(req, res, context)) return true;
  logger.debug("unhandled Agentation route", {
    path,
    method: req.method,
    actorId: options.isAgent ? "agent" : session.userId,
  });
  return false;
}

export { normalizeAgentationPath };
