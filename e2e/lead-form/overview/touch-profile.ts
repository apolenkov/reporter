import assert from "node:assert/strict";

import { E2E_BASE_URL } from "../../setup/environment/base-url.js";
import { awaitSocketOpen, commandSender } from "../../setup/environment/cdp-command.js";
import { command } from "../browser.js";

type CdpSend = ReturnType<typeof commandSender>;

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
  try {
    await awaitSocketOpen(socket);
    const send = commandSender(socket);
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
