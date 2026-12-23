import superjson from "superjson";

import { AUTH_BUDGET, TRPC_BUDGET } from "../constants.ts";
import { type Browser, createBrowser } from "../crawl/driver.ts";
import { configureRate, pace } from "../pairwise/rate.ts";
import { type Role, ROLES } from "../states/types.ts";
import { login } from "../states/worker.ts";

export function sleep(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT)), 0, 0, ms);
}

type RoleName = "lead" | "head" | "viewer" | "admin";

/** One finished call: the evidence the report is built from. */
export type CallRecord = Readonly<{
  step: string;
  role: RoleName;
  path: string;
  ok: boolean;
  /** The step expected the call to be refused (a guard under test), and it was. */
  expected: "ok" | "refused";
  status: number;
  code: string;
}>;

type Outcome = Readonly<{
  ok: boolean;
  status: number;
  code: string;
  data: unknown;
}>;

type Wire = Readonly<{
  result?: { data: { json: unknown; meta?: never } };
  error?: { json: { message?: string; data?: { code?: string } } };
}>;

type CallType = "query" | "mutation";

/** Fetch options: a mutation posts its input; a query carries it in the URL and needs none. */
function requestInit(type: CallType, body: string | undefined) {
  if (type !== "mutation") return {};
  return {
    method: "POST",
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body }),
  };
}

/** In-page request: the browser carries the session cookie, the stand's edge routes `/trpc` to the api. */
function requestScript(path: string, type: CallType, input: unknown): string {
  const body = input === undefined ? undefined : JSON.stringify(superjson.serialize(input));
  const query = type === "query" && body !== undefined ? `?input=${encodeURIComponent(body)}` : "";
  const init = requestInit(type, body);
  return `(async () => {
  const response = await fetch(${JSON.stringify(`/trpc/${path}${query}`)}, ${JSON.stringify({ credentials: "include", ...init })});
  return {status: response.status, text: await response.text()};
})()`;
}

function parse(status: number, text: string): Outcome {
  let wire: Wire;
  try {
    wire = JSON.parse(text) as Wire;
  } catch {
    return { ok: false, status, code: "UNPARSEABLE", data: undefined };
  }
  if (wire.result)
    return {
      ok: true,
      status,
      code: "",
      data: superjson.deserialize(wire.result.data as never),
    };
  const code = wire.error?.json.data?.code ?? "UNKNOWN";
  const message = summarize(wire.error?.json.message ?? "");
  return {
    ok: false,
    status,
    code: `${code}: ${message.slice(0, MESSAGE_CHARS)}`,
    data: undefined,
  };
}

type Issue = Readonly<{
  path?: readonly (string | number)[];
  message?: string;
}>;

/** A rejected input arrives as a JSON list of validation issues: one short line says which fields. */
function summarize(message: string): string {
  if (!message.startsWith("[")) return message;
  try {
    return (JSON.parse(message) as readonly Issue[])
      .map((issue) => `${(issue.path ?? []).join(".")} ${issue.message ?? ""}`)
      .join("; ");
  } catch {
    return message;
  }
}

/** What a step sends and how its call is expected to end. */
interface CallRequest {
  input?: unknown;
  expected?: CallRecord["expected"] | undefined;
}

type CallSpec = Readonly<
  CallRequest & {
    step: string;
    role: RoleName;
    path: string;
    type: CallType;
  }
>;

type Passwords = Readonly<Record<string, string>>;

const MESSAGE_CHARS = 240;

type RoleCall = (step: string, path: string, request?: CallRequest) => Outcome;

export interface RoleCalls {
  query: RoleCall;
  mutate: RoleCall;
}

export interface Api {
  calls: CallRecord[];
  as: (role: RoleName) => RoleCalls;
  close: () => void;
}

function openSignedIn(url: string, passwords: Passwords, name: RoleName): Browser {
  const role: Role | undefined = ROLES.find((r) => r.name === name);
  const password = role ? passwords[role.passwordKey] : undefined;
  if (!role || !password) throw new Error(`No role or password for ${name}`);
  const browser = createBrowser(`scenario-${name}`);
  login(browser, { url }, { role, password });
  return browser;
}

/** One browser per role, signed in on first use and kept until the pool is closed. */
function createBrowserPool(url: string, passwords: Passwords) {
  const browsers = new Map<RoleName, Browser>();
  return {
    browserFor: (name: RoleName): Browser => {
      const open = browsers.get(name);
      if (open) return open;
      const browser = openSignedIn(url, passwords, name);
      browsers.set(name, browser);
      return browser;
    },
    close: (): void => {
      for (const browser of browsers.values()) browser.close();
    },
  };
}

/** Sends one call from the signed-in page, within the shared rate budget. */
function send(browser: Browser, spec: CallSpec): Outcome {
  pace("trpc", 1);
  const raw = browser.evaluate(requestScript(spec.path, spec.type, spec.input)) as {
    status: number;
    text: string;
  };
  return parse(raw.status, raw.text);
}

function toRecord(spec: CallSpec, outcome: Outcome): CallRecord {
  return {
    step: spec.step,
    role: spec.role,
    path: spec.path,
    ok: outcome.ok,
    expected: spec.expected ?? "ok",
    status: outcome.status,
    code: outcome.code,
  };
}

/** Signed-in browsers per role; each one calls `/trpc` like the web client does. */
export function createApi(url: string, passwords: Passwords, ledgerDir: string): Api {
  configureRate("trpc", `${ledgerDir}/trpc.log`, TRPC_BUDGET);
  configureRate("auth", `${ledgerDir}/auth.log`, AUTH_BUDGET);
  const pool = createBrowserPool(url, passwords);
  const calls: CallRecord[] = [];

  const call = (spec: CallSpec): Outcome => {
    const outcome = send(pool.browserFor(spec.role), spec);
    calls.push(toRecord(spec, outcome));
    return outcome;
  };

  /** The calls of one signed-in role: `query(step, path, request)` and `mutate(...)`. */
  const as = (role: RoleName): RoleCalls => ({
    query: (step, path, request) => call({ ...request, step, role, path, type: "query" }),
    mutate: (step, path, request) => call({ ...request, step, role, path, type: "mutation" }),
  });

  return { calls, as, close: pool.close };
}
