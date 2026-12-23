import type { Request, Response } from "express";

import type { DeletionRange } from "./agentation.repository.reads.js";

function compareSequences(left: bigint, right: bigint): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

export interface AgentationSseEvent {
  readonly type: string;
  readonly sessionId?: string;
  readonly timestamp: string;
  readonly sequence: number | bigint;
  readonly payload: unknown;
}

export interface AgentationSseSource {
  loadEvents(after: bigint, scopedSessionId?: string): Promise<readonly AgentationSseEvent[]>;
  loadPending(scopedSessionId?: string): Promise<readonly unknown[]>;
  loadLatestSequence(scopedSessionId?: string): Promise<bigint>;
  loadDeletionEvents(
    sessionId: string,
    range: DeletionRange,
  ): Promise<readonly AgentationSseEvent[]>;
}

export interface AgentationSseOptions {
  readonly req: Request;
  readonly res: Response;
  readonly source: AgentationSseSource;
  readonly scopedSessionId?: string;
  readonly agent: boolean;
  readonly allowGlobal: boolean;
  readonly expectedFrontendOrigin?: string;
  readonly expectedHostname?: string;
  readonly pollIntervalMs?: number;
  readonly heartbeatIntervalMs?: number;
  readonly maxBatchSize?: number;
  readonly setIntervalFn?: (callback: () => void, delay: number) => unknown;
  readonly clearIntervalFn?: (timer: unknown) => void;
  readonly onPollError?: (error: unknown) => void;
}

export interface AgentationSseConnectionCounts {
  readonly activeListeners: number;
  readonly agentListeners: number;
}

const DEFAULT_POLL_INTERVAL_MS = 500;
// Send before the web rewrite proxy's 30-second idle timeout.
const DEFAULT_HEARTBEAT_INTERVAL_MS = 15_000;
const DEFAULT_MAX_BATCH_SIZE = 100;
const HTTP_OK = 200;
const HTTP_FORBIDDEN = 403;
const HTTP_SERVER_ERROR = 500;
const ZERO_SEQUENCE = 0n;
const connections = { active: 0, agent: 0 };

export function getAgentationSseConnectionCounts(): AgentationSseConnectionCounts {
  return {
    activeListeners: connections.active,
    agentListeners: connections.agent,
  };
}

function sequence(value: number | bigint): bigint {
  return typeof value === "bigint" ? value : BigInt(Math.max(0, Math.trunc(value)));
}

function requestQuery(req: Request, name: string): string | undefined {
  const value = req.query[name];
  return typeof value === "string" ? value : undefined;
}

function expectedDomain(options: AgentationSseOptions): string | undefined {
  if (options.expectedHostname) return options.expectedHostname;
  if (!options.expectedFrontendOrigin) return undefined;
  return new URL(options.expectedFrontendOrigin).hostname;
}

function responseOpen(res: Response): boolean {
  return !res.destroyed && !res.writableEnded;
}

function send(res: Response, event: AgentationSseEvent): boolean {
  if (!responseOpen(res)) return false;
  const id = sequence(event.sequence).toString();
  const payload = { ...event, sequence: Number(sequence(event.sequence)) };
  res.write(`id: ${id}\nevent: ${event.type}\ndata: ${JSON.stringify(payload)}\n\n`);
  return true;
}

function sendBatch(res: Response, batch: readonly AgentationSseEvent[]): boolean {
  for (const event of batch) {
    if (!send(res, event)) return false;
  }
  return true;
}

function pendingSessionId(payload: unknown): string | undefined {
  if (typeof payload !== "object" || payload === null) return undefined;
  const value = (payload as Record<string, unknown>).sessionId;
  return typeof value === "string" ? value : undefined;
}

function lastEventSequence(req: Request): bigint | undefined {
  const header = req.header("last-event-id");
  if (header === undefined || !/^\d+$/u.test(header)) return undefined;
  try {
    return BigInt(header);
  } catch {
    return undefined;
  }
}

function pendingEvent(payload: unknown): AgentationSseEvent {
  const sessionId = pendingSessionId(payload);
  return {
    type: "annotation.created",
    ...(sessionId ? { sessionId } : {}),
    timestamp: new Date().toISOString(),
    sequence: ZERO_SEQUENCE,
    payload,
  };
}

async function sendInitialSync(
  options: AgentationSseOptions,
  domain: string | undefined,
  maxBatchSize: number,
): Promise<void> {
  if (!options.agent || options.scopedSessionId) return;
  const pending = await options.source.loadPending(options.scopedSessionId);
  const delivered = pending.slice(0, maxBatchSize);
  // send() drops every event once the response has closed.
  for (const payload of delivered) send(options.res, pendingEvent(payload));
  if (!responseOpen(options.res)) return;
  options.res.write(
    `event: sync.complete\ndata: ${JSON.stringify({ domain: domain ?? "all", count: delivered.length, timestamp: new Date().toISOString() })}\n\n`,
  );
}

function rejectInvalidScope(options: AgentationSseOptions, domain: string | undefined): boolean {
  if (!options.scopedSessionId && !options.allowGlobal) {
    options.res.status(HTTP_FORBIDDEN).json({ error: "Global Agentation stream is disabled." });
    return true;
  }
  if (domain && expectedDomain(options) !== domain) {
    options.res.status(HTTP_FORBIDDEN).json({ error: "Invalid event domain." });
    return true;
  }
  return false;
}

// Returns the cursor for the next page, or undefined once the replay has to stop.
async function replayDeletionPage(
  options: AgentationSseOptions,
  sessionId: string,
  range: DeletionRange,
): Promise<bigint | undefined> {
  const batch = await options.source.loadDeletionEvents(sessionId, range);
  const last = batch.at(-1);
  if (!last || !sendBatch(options.res, batch)) return undefined;
  return sequence(last.sequence);
}

async function replayInitialDeletions(
  options: AgentationSseOptions,
  through: bigint,
  limit: number,
): Promise<void> {
  const sessionId = options.scopedSessionId;
  if (!sessionId || options.agent) return;
  const state: { after: bigint | undefined } = { after: ZERO_SEQUENCE };
  while (state.after !== undefined && state.after < through && responseOpen(options.res)) {
    state.after = await replayDeletionPage(options, sessionId, {
      after: state.after,
      through,
      limit,
    });
  }
}

export async function runAgentationSsePoll(
  options: AgentationSseOptions,
  cursor: bigint,
): Promise<bigint> {
  if (!responseOpen(options.res)) return cursor;
  const batch = (await options.source.loadEvents(cursor, options.scopedSessionId))
    .slice(0, options.maxBatchSize ?? DEFAULT_MAX_BATCH_SIZE)
    .sort((left, right) => {
      const leftSequence = sequence(left.sequence);
      const rightSequence = sequence(right.sequence);
      return compareSequences(leftSequence, rightSequence);
    });
  const state = { next: cursor };
  const sendPendingEvent = (event: AgentationSseEvent): boolean => {
    const eventSequence = sequence(event.sequence);
    if (eventSequence <= state.next) return true;
    if (!send(options.res, event)) return false;
    state.next = eventSequence;
    return true;
  };
  for (const event of batch) {
    if (!sendPendingEvent(event)) break;
  }
  return state.next;
}

interface StreamStart {
  readonly maxBatchSize: number;
  readonly replayCursor: bigint | undefined;
}

async function openStream(
  options: AgentationSseOptions,
  domain: string | undefined,
  { maxBatchSize, replayCursor }: StreamStart,
): Promise<bigint | undefined> {
  if (!responseOpen(options.res)) return;
  options.res.write(": connected\n\n");
  const initialCursor =
    replayCursor ?? (await options.source.loadLatestSequence(options.scopedSessionId));
  if (!responseOpen(options.res)) return;
  if (replayCursor === undefined)
    await replayInitialDeletions(options, initialCursor, maxBatchSize);
  if (!responseOpen(options.res)) return;
  if (replayCursor === undefined) await sendInitialSync(options, domain, maxBatchSize);
  return runAgentationSsePoll({ ...options, maxBatchSize }, initialCursor);
}

async function initializeStream(
  options: AgentationSseOptions,
  domain: string | undefined,
  start: StreamStart,
): Promise<bigint | undefined> {
  try {
    return await openStream(options, domain, start);
  } catch (error: unknown) {
    // Headers already belong to SSE: settle here instead of the JSON handler.
    if (responseOpen(options.res)) options.res.end();
    options.onPollError?.(error);
    return;
  }
}

function writeStreamHeaders(res: Response): void {
  res.status(HTTP_OK).set({
    "content-type": "text/event-stream",
    // Proxy compression would buffer small events until the stream ends.
    "cache-control": "no-cache, no-transform",
    connection: "keep-alive",
  });
  res.flushHeaders();
}

type IntervalTimers = Required<Pick<AgentationSseOptions, "setIntervalFn" | "clearIntervalFn">>;

function intervalTimers(options: AgentationSseOptions): IntervalTimers {
  return {
    setIntervalFn: options.setIntervalFn ?? ((callback, delay) => setInterval(callback, delay)),
    clearIntervalFn:
      options.clearIntervalFn ??
      ((timer: unknown) => {
        clearInterval(timer as never);
      }),
  };
}

function createPollTick(options: AgentationSseOptions, cursor: bigint, limit: number): () => void {
  const state = { cursor, polling: false };
  return () => {
    if (state.polling || !responseOpen(options.res)) return;
    state.polling = true;
    void runAgentationSsePoll({ ...options, maxBatchSize: limit }, state.cursor)
      .then((next) => {
        state.cursor = next;
      })
      .catch((error: unknown) => options.onPollError?.(error))
      .finally(() => {
        state.polling = false;
      });
  };
}

function releaseOnClose({ req, res }: AgentationSseOptions, release: () => void): void {
  const state = { completed: false };
  const cleanup = (): void => {
    if (state.completed) return;
    state.completed = true;
    release();
  };
  req.on("close", cleanup);
  res.on("close", cleanup);
}

function startStreamTimers(options: AgentationSseOptions, cursor: bigint, limit: number): void {
  const { setIntervalFn, clearIntervalFn } = intervalTimers(options);
  connections.active += 1;
  if (options.agent) connections.agent += 1;
  const pollTimer = setIntervalFn(
    createPollTick(options, cursor, limit),
    options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS,
  );
  const heartbeatTimer = setIntervalFn(() => {
    if (responseOpen(options.res)) options.res.write(": ping\n\n");
  }, options.heartbeatIntervalMs ?? DEFAULT_HEARTBEAT_INTERVAL_MS);
  releaseOnClose(options, () => {
    clearIntervalFn(pollTimer);
    clearIntervalFn(heartbeatTimer);
    connections.active -= 1;
    if (options.agent) connections.agent -= 1;
  });
}

export async function startAgentationSse(options: AgentationSseOptions): Promise<void> {
  const domain = requestQuery(options.req, "domain");
  if (rejectInvalidScope(options, domain)) return;

  const replayCursor = lastEventSequence(options.req);
  const maxBatchSize = options.maxBatchSize ?? DEFAULT_MAX_BATCH_SIZE;
  if (!Number.isInteger(maxBatchSize) || maxBatchSize <= 0) {
    options.res.status(HTTP_SERVER_ERROR).json({ error: "Invalid SSE batch configuration." });
    return;
  }

  writeStreamHeaders(options.res);
  const cursor = await initializeStream(options, domain, { maxBatchSize, replayCursor });
  if (cursor === undefined || !responseOpen(options.res)) return;
  startStreamTimers(options, cursor, maxBatchSize);
}
