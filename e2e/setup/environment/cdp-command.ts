interface CdpSocket {
  readonly addEventListener: EventTarget["addEventListener"];
  send(data: string): void;
}

type Result = Record<string, unknown>;
type CdpSender = (method: string, params: object, sessionId?: string) => Promise<Result>;
interface PendingCommand {
  readonly method: string;
  readonly resolve: (result: Result) => void;
  readonly reject: (error: Error) => void;
}

type PendingCommands = Map<number, PendingCommand>;

interface CdpReply {
  readonly id: number;
  readonly error: string | undefined;
  readonly result?: Result;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function malformedReply(): Error {
  return new Error("Malformed CDP reply");
}

function responseError(reply: Record<string, unknown>): string | undefined {
  const { error, result } = reply;
  if (error === undefined && isRecord(result)) return undefined;
  if (result === undefined && isRecord(error) && typeof error.message === "string")
    return error.message;
  throw malformedReply();
}

function replyResult(result: unknown) {
  return isRecord(result) ? { result } : {};
}

function parseReply(data: unknown): CdpReply | null {
  if (typeof data !== "string") throw malformedReply();
  const value: unknown = JSON.parse(data);
  if (!isRecord(value)) throw malformedReply();
  if (!("id" in value) && typeof value.method === "string") return null;
  const { id } = value;
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0) throw malformedReply();
  return {
    id,
    error: responseError(value),
    ...replyResult(value.result),
  };
}

function completeCommand(
  command: PendingCommand,
  error: string | undefined,
  result?: Result,
): void {
  if (error === undefined) command.resolve(result ?? {});
  else command.reject(new Error(`${command.method}: ${error}`));
}

function failPending(waiting: PendingCommands, reason: string): void {
  for (const command of waiting.values()) completeCommand(command, reason);
  waiting.clear();
}

function receiveReply(waiting: PendingCommands, data: unknown): void {
  let reply: CdpReply | null;
  try {
    reply = parseReply(data);
  } catch {
    failPending(waiting, "Malformed CDP reply");
    return;
  }
  if (reply === null || !waiting.has(reply.id)) return;
  const command = waiting.get(reply.id);
  if (command === undefined) return;
  waiting.delete(reply.id);
  completeCommand(command, reply.error, reply.result);
}

/** Pairs each CDP command with one validated reply that carries the same id. */
export function commandSender(socket: CdpSocket): CdpSender {
  let counter = 0;
  const waiting: PendingCommands = new Map();
  let failure: string | undefined;
  function disconnect(event: Event): void {
    failure ??= `CDP socket ${event.type}`;
    failPending(waiting, failure);
  }
  socket.addEventListener("close", disconnect);
  socket.addEventListener("error", disconnect);
  socket.addEventListener("message", (event) => {
    receiveReply(waiting, event instanceof MessageEvent ? event.data : undefined);
  });
  return (method, params, sessionId) => {
    if (failure !== undefined) return Promise.reject(new Error(`${method}: ${failure}`));
    counter += 1;
    return sendCommand(socket, waiting, {
      id: counter,
      method,
      params,
      ...(sessionId ? { sessionId } : {}),
    });
  };
}

interface Command {
  readonly id: number;
  readonly method: string;
  readonly params: object;
  readonly sessionId?: string;
}

function sendCommand(
  socket: CdpSocket,
  waiting: PendingCommands,
  command: Command,
): Promise<Result> {
  const { id, method } = command;
  return new Promise<Result>((resolve, reject) => {
    waiting.set(id, { method, resolve, reject });
    try {
      socket.send(JSON.stringify(command));
    } catch (error) {
      waiting.delete(id);
      reject(error instanceof Error ? error : new Error("CDP send failed", { cause: error }));
    }
  });
}

function abortError(signal: AbortSignal): Error {
  return signal.reason instanceof Error
    ? signal.reason
    : new Error("CDP connect aborted", { cause: signal.reason });
}

export function awaitSocketOpen(
  socket: Pick<CdpSocket, "addEventListener">,
  signal?: AbortSignal,
): Promise<void> {
  if (signal?.aborted) return Promise.reject(abortError(signal));
  return new Promise<void>((resolve, reject) => {
    const failed = () => {
      reject(new Error("CDP connect"));
    };
    socket.addEventListener(
      "open",
      () => {
        resolve();
      },
      { once: true },
    );
    socket.addEventListener("close", failed, { once: true });
    socket.addEventListener("error", failed, { once: true });
    signal?.addEventListener(
      "abort",
      () => {
        reject(abortError(signal));
      },
      { once: true },
    );
  });
}
