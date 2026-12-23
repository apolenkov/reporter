// The slice of shell semantics the deploy scripts rely on: child processes with
// their exit statuses, `set -e` style exits, EXIT/INT/TERM traps and sourcing.
// Commands are always spawned asynchronously, so a signal handler can run while
// a child is in the foreground.
import { type ChildProcess, spawn } from "node:child_process";
import { accessSync, closeSync, constants, openSync, readSync, statSync, writeSync } from "node:fs";
import { delimiter, join } from "node:path";
import { isatty } from "node:tty";

const SIGNAL_STATUS = { SIGHUP: 129, SIGINT: 130, SIGTERM: 143 } as const;
const SIGNAL_BASE = 128;
const NOT_FOUND = 127;
const PROMPT_RETRY_MS = 50;

type Stream = "ignore" | "inherit" | number;

export interface RunOptions {
  readonly cwd?: string;
  readonly env?: NodeJS.ProcessEnv;
  readonly input?: string;
  readonly stdin?: Stream;
  readonly stdout?: Stream;
  readonly stderr?: Stream;
}

type Command = readonly [name: string, args: readonly string[], options?: RunOptions];

export const QUIET: RunOptions = { stdout: "ignore", stderr: "ignore" };

/** Ends the script with a status, after the pending cleanups. */
class ExitError extends Error {}

export function exit(status: number): never {
  throw new ExitError(`exit ${status}`, { cause: status });
}

function writeOnce(descriptor: number, data: Buffer, offset: number): number {
  try {
    return writeSync(descriptor, data, offset);
  } catch (error) {
    if (!isErrno(error, "EAGAIN")) throw error;
    return 0;
  }
}

function writeAll(descriptor: number, text: string): void {
  const data = Buffer.from(text);
  let offset = 0;
  while (offset < data.length) {
    offset += writeOnce(descriptor, data, offset);
  }
}

function isErrno(error: unknown, code: string): boolean {
  return error instanceof Error && "code" in error && error.code === code;
}

export const say = (line: string): void => {
  writeAll(1, `${line}\n`);
};

export const warn = (line: string): void => {
  writeAll(2, `${line}\n`);
};

export function fail(message: string, status = 1): never {
  warn(message);
  return exit(status);
}

const signals: { pending: number; cleaning: boolean; trapped: boolean } = {
  pending: 0,
  cleaning: false,
  trapped: false,
};

function trapSignals(): void {
  if (signals.trapped) return;
  signals.trapped = true;
  for (const [name, status] of Object.entries(SIGNAL_STATUS)) {
    process.on(name, () => {
      signals.pending = status;
    });
  }
}

/** Like bash, a trapped signal takes effect once the foreground child ends. */
function checkInterrupted(): void {
  if (signals.pending !== 0 && !signals.cleaning) exit(signals.pending);
}

function statusOf(error: unknown): number {
  const status = error instanceof ExitError ? error.cause : undefined;
  if (typeof status === "number") return status;
  warn(error instanceof Error ? error.message : String(error));
  return 1;
}

/**
 * `trap cleanup EXIT` plus the INT/TERM/HUP traps around `body`. `cleanup`
 * receives the status of the body and returns the final one.
 */
export async function withCleanup(
  body: () => Promise<void>,
  cleanup: (status: number) => Promise<number>,
): Promise<void> {
  trapSignals();
  let status = 0;
  try {
    await body();
    checkInterrupted();
  } catch (error) {
    status = statusOf(error);
  }
  signals.cleaning = true;
  try {
    status = await cleanup(status);
  } finally {
    signals.cleaning = false;
  }
  if (status !== 0) exit(status);
}

export async function main(script: () => Promise<void>): Promise<void> {
  try {
    await script();
  } catch (error) {
    process.exitCode = statusOf(error);
  }
}

function begin(
  [name, args, options = {}]: Command,
  pipes: { readonly stdin?: boolean; readonly stdout?: boolean } = {},
): ChildProcess {
  const stdin = options.input === undefined && pipes.stdin !== true;
  const child = spawn(name, [...args], {
    cwd: options.cwd,
    env: options.env,
    stdio: [
      stdin ? (options.stdin ?? "inherit") : "pipe",
      pipes.stdout === true ? "pipe" : (options.stdout ?? "inherit"),
      options.stderr ?? "inherit",
    ],
  });
  if (options.input !== undefined) {
    // A child that exits without reading closes the pipe: its status tells.
    child.stdin?.on("error", () => child.stdin?.destroy());
    child.stdin?.end(options.input);
  }
  return child;
}

function ended(child: ChildProcess, name: string): Promise<number> {
  return new Promise((done) => {
    child.on("error", () => {
      warn(`${name}: command not found`);
      done(NOT_FOUND);
    });
    child.on("close", (code, signal) => {
      done(code ?? SIGNAL_BASE + signalNumber(signal));
    });
  });
}

function signalNumber(signal: NodeJS.Signals | null): number {
  const known: Partial<Record<NodeJS.Signals, number>> = SIGNAL_STATUS;
  return signal === null ? 0 : (known[signal] ?? SIGNAL_BASE) - SIGNAL_BASE;
}

/** Exit status of a command; the caller decides what a failure means. */
export async function run(
  name: string,
  args: readonly string[],
  options: RunOptions = {},
): Promise<number> {
  checkInterrupted();
  const status = await ended(begin([name, args, options]), name);
  checkInterrupted();
  return status;
}

/** A command under `set -e`: a failure ends the script with its status. */
export async function check(
  name: string,
  args: readonly string[],
  options: RunOptions = {},
): Promise<void> {
  const status = await run(name, args, options);
  if (status !== 0) exit(status);
}

/** `$(...)`: status, raw stdout and its text without trailing newlines. */
export async function capture(
  name: string,
  args: readonly string[],
  options: RunOptions = {},
): Promise<{ status: number; raw: Buffer; text: string }> {
  checkInterrupted();
  const child = begin([name, args, options], { stdout: true });
  const chunks: Buffer[] = [];
  child.stdout?.on("data", (chunk: Buffer) => chunks.push(chunk));
  const status = await ended(child, name);
  checkInterrupted();
  const raw = Buffer.concat(chunks);
  const text = raw.toString("utf8");
  let end = text.length;
  while (text[end - 1] === "\n") end -= 1;
  return { status, raw, text: text.slice(0, end) };
}

export async function output(
  name: string,
  args: readonly string[],
  options: RunOptions = {},
): Promise<string> {
  const result = await capture(name, args, options);
  if (result.status !== 0) exit(result.status);
  return result.text;
}

/** `from | to` under `pipefail`: the rightmost non-zero status. */
export async function pipeline(from: Command, to: Command): Promise<number> {
  checkInterrupted();
  const source = begin(from, { stdout: true });
  const sink = begin(to, { stdin: true });
  const drain = (): void => {
    source.stdout?.unpipe();
    source.stdout?.resume();
  };
  sink.stdin?.on("error", drain);
  sink.on("close", drain);
  if (sink.stdin) source.stdout?.pipe(sink.stdin);
  const [left, right] = await Promise.all([ended(source, from[0]), ended(sink, to[0])]);
  checkInterrupted();
  return right === 0 ? left : right;
}

/**
 * `command >log 2>&1 &`: the child is not waited for. A `detached` one gets its
 * own session and outlives the script.
 */
export function background([name, args]: Command, log: string, detached = false): ChildProcess {
  const descriptor = openSync(log, "w");
  const child = spawn(name, [...args], {
    detached,
    stdio: ["ignore", descriptor, descriptor],
  });
  child.on("error", (error) => {
    warn(error.message);
  });
  child.unref();
  closeSync(descriptor);
  return child;
}

export async function pause(seconds: number): Promise<void> {
  await run("sleep", [String(seconds)]);
}

export function isFile(path: string): boolean {
  return statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;
}

export function isDirectory(path: string): boolean {
  return statSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false;
}

function isExecutable(path: string): boolean {
  try {
    accessSync(path, constants.X_OK);
    return isFile(path);
  } catch {
    return false;
  }
}

/** `command -v` for external tools. */
export function hasTool(name: string): boolean {
  return (process.env.PATH ?? "")
    .split(delimiter)
    .some((directory) => isExecutable(join(directory || ".", name)));
}

function readByteOnce(buffer: Buffer): number {
  try {
    return readSync(0, buffer, 0, 1, null);
  } catch (error) {
    if (!isErrno(error, "EAGAIN")) throw error;
    return -1;
  }
}

function readByte(buffer: Buffer): number {
  for (;;) {
    const byte = readByteOnce(buffer);
    if (byte >= 0) return byte;
    const cell = new Int32Array(new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT));
    Atomics.wait(cell, 0, 0, PROMPT_RETRY_MS);
  }
}

function readLineBytes(): number[] {
  const buffer = Buffer.alloc(1);
  const bytes: number[] = [];
  for (;;) {
    if (readByte(buffer) === 0) exit(1);
    const byte = buffer.readUInt8(0);
    if (byte === "\n".codePointAt(0)) break;
    bytes.push(byte);
  }
  return bytes;
}

/** `read -r -p`: the prompt shows on a terminal only; end of input fails. */
export function ask(prompt: string): string {
  if (isatty(0)) writeAll(2, prompt);
  return Buffer.from(readLineBytes()).toString("utf8").trim();
}

/** `${2:?message}`: the value that follows an option. */
export function optionValue(value: string | undefined, message: string): string {
  if (!value) return fail(`${process.argv[1] ?? ""}: ${message}`);
  return value;
}

/** A non-empty value, or the fallback when the value is unset or empty. */
export function valueOrFallback<T>(value: string | undefined, fallback: T): string | T {
  return value === undefined || value === "" ? fallback : value;
}

/**
 * `set -a; . file`: the file is shell syntax, so bash itself evaluates it and
 * hands the resulting environment back.
 */
export async function sourceEnv(path: string): Promise<Record<string, string>> {
  const script =
    'set -euo pipefail; set -a; . "$1"; exec "$2" -e "process.stdout.write(JSON.stringify(process.env))"';
  const json = await output("/bin/bash", ["-c", script, "bash", path, process.execPath]);
  return JSON.parse(json) as Record<string, string>;
}
