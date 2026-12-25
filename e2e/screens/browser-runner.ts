import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const execute = promisify(execFile);
const CONFIG_FILE_NAME = "agent-browser.json";
const COMMAND_TIMEOUT_MS = 40_000;
// Cold navigation includes browser startup and the CLI's bounded socket attempts.
const OPEN_TIMEOUT_MS = 180_000;
const SESSION_ID = /^[a-zA-Z0-9_-]+$/u;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The runner only passes environment agent-browser understands on this machine. */
function runnerEnvironment(session: string): NodeJS.ProcessEnv {
  return {
    ...Object.fromEntries(
      Object.entries(process.env).filter(([name]) => !name.startsWith("AGENT_BROWSER_")),
    ),
    AGENT_BROWSER_SESSION: session,
  };
}

export interface BrowserConfig {
  readonly configDir: string;
  readonly base: string;
}

/** A private agent-browser config and the session-id prefix of one run. */
export async function createBrowserConfig(): Promise<BrowserConfig> {
  const configDir = await mkdtemp(join(tmpdir(), "weeklyreport-shots-"));
  try {
    await writeFile(join(configDir, CONFIG_FILE_NAME), "{}\n", { encoding: "utf8" });
    const prefix = `shots-${String(Date.now())}-${String(process.pid)}`;
    const { stdout } = await execute(
      "agent-browser",
      [
        "--config",
        join(configDir, CONFIG_FILE_NAME),
        "session",
        "id",
        "--scope",
        "worktree",
        "--prefix",
        prefix,
      ],
      { encoding: "utf8", timeout: COMMAND_TIMEOUT_MS },
    );
    const base = stdout.trim();
    assert(SESSION_ID.test(base), "Invalid agent-browser session id");
    return { configDir, base };
  } catch (error: unknown) {
    await rm(configDir, { recursive: true, force: true });
    throw error;
  }
}

export async function disposeBrowserConfig(configDir: string): Promise<void> {
  await rm(configDir, { recursive: true, force: true });
}

/** One owned browser profile; the screenshots of one role live in one session. */
export interface ShotBrowser {
  readonly session: string;
  run: (args: readonly string[]) => Promise<Record<string, unknown>>;
  close: () => Promise<void>;
}

/** Keeps the captured stdout of a failed command inside its error. */
function withStdout(error: unknown): never {
  if (
    error instanceof Error &&
    "stdout" in error &&
    typeof error.stdout === "string" &&
    error.stdout !== ""
  ) {
    throw new Error(`${error.message}\n${error.stdout}`);
  }
  throw error;
}

/** Runs one agent-browser command in the session and unwraps its JSON data. */
async function runInSession(
  configPath: string,
  session: string,
  args: readonly string[],
): Promise<Record<string, unknown>> {
  const { stdout } = await execute(
    "agent-browser",
    ["--config", configPath, "--session", session, "--json", ...args],
    {
      encoding: "utf8",
      timeout: args[0] === "open" ? OPEN_TIMEOUT_MS : COMMAND_TIMEOUT_MS,
      maxBuffer: 8_388_608,
      env: runnerEnvironment(session),
    },
  ).catch(withStdout);
  const response: unknown = JSON.parse(stdout);
  assert(isRecord(response), "agent-browser returned an invalid JSON response");
  assert(response.success === true, `agent-browser command failed: ${args.join(" ")}`);
  assert(isRecord(response.data), "Invalid agent-browser response data");
  return response.data;
}

export function openSession(config: BrowserConfig, name: string): ShotBrowser {
  const session = `${config.base}-${name}`;
  assert(SESSION_ID.test(session), `Invalid session name: ${name}`);
  const configPath = join(config.configDir, CONFIG_FILE_NAME);
  const run = (args: readonly string[]): Promise<Record<string, unknown>> =>
    runInSession(configPath, session, args);
  return {
    session,
    run,
    close: async (): Promise<void> => {
      const data = await run(["close"]);
      assert(data.closed === true, "agent-browser did not close the owned session");
    },
  };
}
