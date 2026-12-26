interface CdpSocket {
  readonly addEventListener: EventTarget["addEventListener"];
  send(data: string): void;
}

type CdpSender = (method: string, params: object) => Promise<void>;
type PendingCommands = Map<number, (error: string | undefined) => void>;

interface CdpReply {
  readonly id: number;
  readonly error: string | undefined;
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

function parseReply(data: unknown): CdpReply | null {
  if (typeof data !== "string") throw malformedReply();
  const value: unknown = JSON.parse(data);
  if (!isRecord(value)) throw malformedReply();
  if (!("id" in value) && typeof value.method === "string") return null;
  const { id } = value;
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0) throw malformedReply();
  return { id, error: responseError(value) };
}

function failPending(waiting: PendingCommands, reason: string): void {
  for (const complete of waiting.values()) complete(reason);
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
  if (reply === null) return;
  const complete = waiting.get(reply.id);
  if (complete === undefined) return;
  waiting.delete(reply.id);
  complete(reply.error);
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
  return (method, params) => {
    if (failure !== undefined) return Promise.reject(new Error(`${method}: ${failure}`));
    counter += 1;
    return sendCommand(socket, waiting, { id: counter, method, params });
  };
}

interface Command {
  readonly id: number;
  readonly method: string;
  readonly params: object;
}

function sendCommand(socket: CdpSocket, waiting: PendingCommands, command: Command): Promise<void> {
  const { id, method } = command;
  return new Promise<void>((resolve, reject) => {
    waiting.set(id, (error) => {
      if (error === undefined) resolve();
      else reject(new Error(`${method}: ${error}`));
    });
    try {
      socket.send(JSON.stringify(command));
    } catch (error) {
      waiting.delete(id);
      reject(error instanceof Error ? error : new Error("CDP send failed", { cause: error }));
    }
  });
}
