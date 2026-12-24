import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const execute = promisify(execFile);

export const AGENT_BROWSER_VERSION = "0.42.0";
const ALIVE_TIMEOUT_MS = 30_000;

/** Runs one agent-browser command and resolves to its standard output. */
export type BrowserCommand = (args: readonly string[], signal: AbortSignal) => Promise<string>;

/** Accepts only the exact pinned release; prereleases such as 0.39.0-rc.1 fail. */
export function assertAgentBrowserVersion(output: string): void {
  const actual = output.trim().split(/\s+/u).at(-1) ?? "";
  if (actual !== AGENT_BROWSER_VERSION) {
    throw new Error(
      `E2E requires agent-browser ${AGENT_BROWSER_VERSION}, found ${JSON.stringify(actual)}`,
    );
  }
}

/** Fails fast before any browser session when the installed CLI is not the pinned version. */
export async function verifyInstalledAgentBrowser(signal: AbortSignal): Promise<void> {
  const { stdout } = await execute("agent-browser", ["--version"], {
    encoding: "utf8",
    timeout: 40_000,
    signal,
  });
  assertAgentBrowserVersion(stdout);
}

const runIsolated: BrowserCommand = async (args, signal) => {
  const directory = await mkdtemp(join(tmpdir(), "weeklyreport-e2e-alive-"));
  try {
    const config = join(directory, "agent-browser.json");
    await writeFile(config, "{}\n", "utf8");
    const { stdout } = await execute("agent-browser", ["--config", config, ...args], {
      encoding: "utf8",
      timeout: ALIVE_TIMEOUT_MS,
      signal,
      env: Object.fromEntries(
        Object.entries(process.env).filter(([name]) => !name.startsWith("AGENT_BROWSER_")),
      ),
    });
    return stdout;
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
};

function assertSucceeded(output: string): void {
  const response: unknown = JSON.parse(output);
  if (typeof response !== "object" || response === null || !("success" in response)) {
    throw new Error("agent-browser returned an invalid JSON response");
  }
  if (response.success !== true) throw new Error(`agent-browser command failed: ${output.trim()}`);
}

/** Opens and closes a blank page, so a dead browser stops the run before the first scenario. */
export async function verifyBrowserAlive(
  signal: AbortSignal,
  run: BrowserCommand = runIsolated,
): Promise<void> {
  const session = ["--session", `e2e-alive-${process.pid}-${Date.now()}`, "--json"];
  // Closing has its own time limit: it must still run after the run is aborted.
  const close = async (): Promise<void> => {
    assertSucceeded(await run([...session, "close"], AbortSignal.timeout(ALIVE_TIMEOUT_MS)));
  };
  try {
    assertSucceeded(await run([...session, "open", "about:blank"], signal));
  } catch (error) {
    await close().catch(() => undefined);
    throw new Error("The browser is not alive: it could not open a blank page", { cause: error });
  }
  await close();
}
