import { after, afterEach, before, beforeEach } from "node:test";

import { globalSetup } from "../setup/global-setup.js";
import { prepareE2eData } from "../setup/lane/reset.js";
import { installShutdown, runtimeSignal } from "../setup/running-app-target/shutdown.js";
import { beginTestSessions, closeOwnedSessions, disposeSessions } from "./browser.js";

const SETUP_TIMEOUT_MS = 120_000;
const CLEANUP_TIMEOUT_MS = 45_000;

async function startTest(context: { readonly signal: AbortSignal }): Promise<void> {
  const signal = runtimeSignal(context.signal);
  beginTestSessions(signal);
  await prepareE2eData("demo", signal);
}

export function registerE2eHooks(): void {
  let uninstallShutdown: (() => void) | undefined;
  before(
    async (context) => {
      uninstallShutdown = installShutdown(disposeSessions);
      await globalSetup(runtimeSignal(context.signal));
    },
    {
      timeout: SETUP_TIMEOUT_MS,
    },
  );
  beforeEach(startTest, { timeout: SETUP_TIMEOUT_MS });
  afterEach(closeOwnedSessions, { timeout: CLEANUP_TIMEOUT_MS });
  after(
    async () => {
      try {
        await disposeSessions();
      } finally {
        uninstallShutdown?.();
      }
    },
    { timeout: CLEANUP_TIMEOUT_MS },
  );
}
