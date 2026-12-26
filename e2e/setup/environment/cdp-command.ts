interface CdpSocket {
  addEventListener(type: "message", listener: (event: MessageEvent) => void): void;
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

function failPending(waiting: PendingCommands): void {
  for (const complete of waiting.values()) complete("Malformed CDP reply");
  waiting.clear();
}

function receiveReply(waiting: PendingCommands, data: unknown): void {
  let reply: CdpReply | null;
  try {
    reply = parseReply(data);
  } catch {
    failPending(waiting);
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
  socket.addEventListener("message", (event) => {
    receiveReply(waiting, event.data);
  });
  return (method, params) =>
    new Promise<void>((resolve, reject) => {
      counter += 1;
      const id = counter;
      waiting.set(id, (error) => {
        if (error === undefined) resolve();
        else reject(new Error(`${method}: ${error}`));
      });
      try {
        socket.send(JSON.stringify({ id, method, params }));
      } catch (error) {
        waiting.delete(id);
        reject(error instanceof Error ? error : new Error("CDP send failed", { cause: error }));
      }
    });
}
