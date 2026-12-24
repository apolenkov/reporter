import { initializeSessions } from "../lead-form/browser.js";
import {
  verifyBrowserAlive,
  verifyInstalledAgentBrowser,
} from "./environment/agent-browser-version.js";
import { assertRunningAppTarget } from "./running-app-target/running-app-target.js";
import { validateE2eRuntimeTarget } from "./running-app-target/runtime-target.js";

export async function globalSetup(signal: AbortSignal): Promise<void> {
  validateE2eRuntimeTarget("e2e-global-setup");
  await assertRunningAppTarget(signal);
  await verifyInstalledAgentBrowser(signal);
  await verifyBrowserAlive(signal);
  await initializeSessions(signal);
}
