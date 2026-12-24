import assert from "node:assert/strict";

import { E2E_BASE_URL } from "../../setup/environment/base-url.js";
import { command } from "../browser.js";

type CdpResult = Record<string, unknown>;
type CdpSend = (method: string, params: CdpResult, sessionId?: string) => Promise<CdpResult>;

type PendingCalls = Map<
  number,
  {
    resolve: (result: CdpResult) => void;
    reject: (error: Error) => void;
  }
>;

function settleCall(pending: PendingCalls, data: string): void {
  const response = JSON.parse(data) as {
    id?: number;
    result?: CdpResult;
    error?: { message: string };
  };
  if (response.id === undefined) return;
  const promise = pending.get(response.id);
  if (!promise) return;
  pending.delete(response.id);
  if (response.error) promise.reject(new Error(response.error.message));
  else promise.resolve(response.result ?? {});
}

function createCdpSender(socket: WebSocket): CdpSend {
  let nextId = 0;
  const pending: PendingCalls = new Map();
  socket.addEventListener("message", (event: MessageEvent<string>) => {
    settleCall(pending, event.data);
  });
  return (method, params, sessionId) =>
    new Promise<CdpResult>((resolve, reject) => {
      const id = ++nextId;
      pending.set(id, { resolve, reject });
      socket.send(
        JSON.stringify({
          id,
          method,
          params,
          ...(sessionId ? { sessionId } : {}),
        }),
      );
    });
}

async function attachToReportPage(send: CdpSend): Promise<string> {
  const targets = await send("Target.getTargets", {});
  const targetInfos = targets.targetInfos as {
    targetId: string;
    type: string;
    url: string;
  }[];
  const target = targetInfos.find(
    (candidate) => candidate.type === "page" && candidate.url.startsWith(E2E_BASE_URL),
  );
  assert.ok(target, "Expected the active E2E page target");
  const attached = await send("Target.attachToTarget", {
    targetId: target.targetId,
    flatten: true,
  });
  assert.equal(typeof attached.sessionId, "string");
  return attached.sessionId as string;
}

function waitForOpen(socket: WebSocket): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    socket.addEventListener(
      "open",
      () => {
        resolve();
      },
      { once: true },
    );
    socket.addEventListener(
      "error",
      () => {
        reject(new Error("CDP connection failed"));
      },
      {
        once: true,
      },
    );
  });
}

interface Viewport {
  readonly width: number;
  readonly height: number;
}

async function applyTouchProfile(
  send: CdpSend,
  sessionId: string,
  { width, height }: Viewport,
): Promise<void> {
  await send(
    "Emulation.setDeviceMetricsOverride",
    { width, height, deviceScaleFactor: 3, mobile: true },
    sessionId,
  );
  await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 }, sessionId);
  await send(
    "Emulation.setEmulatedMedia",
    {
      media: "screen",
      features: [
        { name: "pointer", value: "coarse" },
        { name: "hover", value: "none" },
      ],
    },
    sessionId,
  );
}

export async function emulateTouchProfile(width: number, height: number): Promise<() => void> {
  const browser = await command(["get", "cdp-url"]);
  assert.equal(typeof browser.cdpUrl, "string");
  const socket = new WebSocket(browser.cdpUrl as string);
  await waitForOpen(socket);
  const send = createCdpSender(socket);
  try {
    const sessionId = await attachToReportPage(send);
    await applyTouchProfile(send, sessionId, { width, height });
    return () => {
      socket.close();
    };
  } catch (error) {
    socket.close();
    throw error;
  }
}
