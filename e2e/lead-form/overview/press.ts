// agent-browser 0.38–0.39 `press` sends the Windows virtual-key code as
// nativeVirtualKeyCode. Chrome on macOS reads that field as a native key code
// (Escape 27 is the Minus key), after which the page receives thousands of
// phantom keydown events per second until it navigates. The flood saturates
// the main thread, so timers (Radix focus restore) and touch handling stall
// for tens of seconds. Ordinary page events omit nativeVirtualKeyCode; native
// fullscreen Escape needs the platform code to reach Chromium's browser UI.
// Chromium's dom_code_data.inc maps Escape to XKB 0x09 and Mac 0x35.
const MACOS_ESCAPE_KEY_CODE = 0x35;
const XKB_ESCAPE_KEY_CODE = 0x09;
const FULLSCREEN_ESCAPE_CODES = new Map<NodeJS.Platform, number>([
  ["darwin", MACOS_ESCAPE_KEY_CODE],
  ["linux", XKB_ESCAPE_KEY_CODE],
]);
const META = 4;
const SHIFT = 8;
const MODIFIER_BITS = new Map([
  ["Alt", 1],
  ["Control", 2],
  ["Meta", META],
  ["Shift", SHIFT],
]);

interface KeyDefinition {
  readonly key: string;
  readonly code: string;
  readonly keyCode: number;
  readonly text?: string;
  readonly command?: string;
}

const NAMED_KEYS: Readonly<Record<string, KeyDefinition>> = {
  Enter: { key: "Enter", code: "Enter", keyCode: 13, text: "\r" },
  Escape: { key: "Escape", code: "Escape", keyCode: 27 },
  Tab: { key: "Tab", code: "Tab", keyCode: 9 },
  Space: { key: " ", code: "Space", keyCode: 32, text: " " },
  Backspace: {
    key: "Backspace",
    code: "Backspace",
    keyCode: 8,
    command: "deleteBackward",
  },
  ArrowLeft: {
    key: "ArrowLeft",
    code: "ArrowLeft",
    keyCode: 37,
    command: "moveLeft",
  },
  ArrowUp: { key: "ArrowUp", code: "ArrowUp", keyCode: 38, command: "moveUp" },
  ArrowRight: {
    key: "ArrowRight",
    code: "ArrowRight",
    keyCode: 39,
    command: "moveRight",
  },
  ArrowDown: {
    key: "ArrowDown",
    code: "ArrowDown",
    keyCode: 40,
    command: "moveDown",
  },
  Home: {
    key: "Home",
    code: "Home",
    keyCode: 36,
    command: "moveToBeginningOfLine",
  },
  End: { key: "End", code: "End", keyCode: 35, command: "moveToEndOfLine" },
};

export interface KeyEvent {
  readonly type: "keyDown" | "rawKeyDown" | "keyUp";
  readonly key: string;
  readonly code: string;
  readonly windowsVirtualKeyCode: number;
  readonly nativeVirtualKeyCode?: number;
  readonly modifiers: number;
  readonly text?: string;
  readonly unmodifiedText?: string;
  readonly commands?: readonly string[];
}

function definition(name: string): KeyDefinition {
  const named = NAMED_KEYS[name];
  if (named) return named;
  if (/^[a-z0-9]$/u.test(name)) {
    const upper = name.toUpperCase();
    return {
      key: name,
      code: /\d/u.test(name) ? `Digit${name}` : `Key${upper}`,
      keyCode: upper.charCodeAt(0),
      text: name,
    };
  }
  throw new Error(`Unsupported E2E key: ${name}`);
}

function parseKeySpec(spec: string): { readonly name: string; readonly modifiers: number } {
  const parts = spec.split("+");
  const name = parts.pop();
  if (name === undefined) throw new Error("Empty E2E key spec");
  let modifiers = 0;
  for (const modifier of parts) {
    const bit = MODIFIER_BITS.get(modifier);
    if (bit === undefined) {
      throw new Error(`Unsupported E2E key modifier in ${spec}`);
    }
    modifiers += bit;
  }
  return { name, modifiers };
}

function nativeFullscreenEscape(spec: string, fullscreen: boolean, platform: NodeJS.Platform) {
  const nativeCode = FULLSCREEN_ESCAPE_CODES.get(platform);
  return fullscreen && spec === "Escape" && nativeCode !== undefined
    ? { nativeVirtualKeyCode: nativeCode }
    : {};
}

type KeyEventBase = Omit<KeyEvent, "type" | "text" | "unmodifiedText" | "commands">;

/** Shift turns a caret movement into a selection. */
function editingCommand(def: KeyDefinition, modifiers: number): string | undefined {
  return def.command !== undefined && modifiers & SHIFT
    ? `${def.command}AndModifySelection`
    : def.command;
}

function keyDownEvent(base: KeyEventBase, def: KeyDefinition): KeyEvent {
  const typed = def.text !== undefined && (base.modifiers & ~SHIFT) === 0;
  const command = editingCommand(def, base.modifiers);
  return {
    ...base,
    type: typed ? "keyDown" : "rawKeyDown",
    ...(typed ? { text: def.text, unmodifiedText: def.text } : {}),
    ...(command === undefined ? {} : { commands: [command] }),
  };
}

/** Expands "Control+Enter"-style specs into the CDP key down/up pair. */
export function keyEvents(
  spec: string,
  fullscreen = false,
  platform = process.platform,
): readonly [KeyEvent, KeyEvent] {
  const { name, modifiers } = parseKeySpec(spec);
  const def = definition(name);
  const base = {
    key: def.key,
    code: def.code,
    windowsVirtualKeyCode: def.keyCode,
    ...nativeFullscreenEscape(spec, fullscreen, platform),
    modifiers,
  };
  return [keyDownEvent(base, def), { ...base, type: "keyUp" }];
}

interface PageTarget {
  readonly type: string;
  readonly url: string;
  readonly webSocketDebuggerUrl: string;
}

interface CdpConnection {
  readonly send: (method: string, params: object) => Promise<void>;
  readonly close: () => void;
}

interface PageSocket extends CdpConnection {
  readonly url: string;
}

function abortError(signal: AbortSignal): Error {
  return signal.reason instanceof Error
    ? signal.reason
    : new Error("CDP connect aborted", { cause: signal.reason });
}

function awaitSocketOpen(socket: WebSocket, signal: AbortSignal): Promise<void> {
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
        reject(new Error("CDP connect"));
      },
      {
        once: true,
      },
    );
    signal.addEventListener(
      "abort",
      () => {
        reject(abortError(signal));
      },
      { once: true },
    );
  });
}

/** Pairs each CDP command with the reply that carries the same id. */
function commandSender(socket: WebSocket): CdpConnection["send"] {
  let counter = 0;
  const waiting = new Map<number, (error: string | undefined) => void>();
  socket.addEventListener("message", (event) => {
    const reply = JSON.parse(String(event.data)) as {
      id?: number;
      error?: { message: string };
    };
    if (reply.id !== undefined) waiting.get(reply.id)?.(reply.error?.message);
  });
  return (method, params) =>
    new Promise<void>((resolve, reject) => {
      counter += 1;
      waiting.set(counter, (error) => {
        if (error === undefined) resolve();
        else reject(new Error(`${method}: ${error}`));
      });
      socket.send(JSON.stringify({ id: counter, method, params }));
    });
}

async function connect(webSocketUrl: string, signal: AbortSignal): Promise<CdpConnection> {
  const socket = new WebSocket(webSocketUrl);
  await awaitSocketOpen(socket, signal);
  return {
    send: commandSender(socket),
    close: () => {
      socket.close();
    },
  };
}

const pageSockets = new Map<string, PageSocket>();

/**
 * Closing a CDP client resets the page's offline emulation, so each session
 * keeps one page socket open until its browser closes.
 */
export function releasePressSocket(session: string): void {
  pageSockets.get(session)?.close();
  pageSockets.delete(session);
}

interface PressContext {
  /** Executes an agent-browser command for the session. */
  readonly run: (args: readonly string[], session: string) => Promise<Record<string, unknown>>;
  readonly signal: AbortSignal;
}

async function findPageTarget(session: string, { run, signal }: PressContext): Promise<PageTarget> {
  const { cdpUrl } = await run(["get", "cdp-url"], session);
  const { url } = await run(["get", "url"], session);
  if (typeof cdpUrl !== "string" || typeof url !== "string") {
    throw new TypeError("agent-browser returned no CDP or page URL");
  }
  const listing = await fetch(new URL("/json/list", cdpUrl.replace(/^ws/u, "http")), { signal });
  const pages = ((await listing.json()) as PageTarget[]).filter((target) => target.type === "page");
  const page = pages.length === 1 ? pages.at(0) : pages.find((target) => target.url === url);
  if (!page) throw new Error(`No unique page target for ${url}`);
  return page;
}

/** Reuses the session's open page socket, replacing it when the page target changed. */
async function pageSocket(session: string, url: string, signal: AbortSignal): Promise<PageSocket> {
  const existing = pageSockets.get(session);
  if (existing?.url === url) return existing;
  releasePressSocket(session);
  const opened = { ...(await connect(url, signal)), url };
  pageSockets.set(session, opened);
  return opened;
}

/**
 * Dispatches a key press to the session's page over a direct page socket.
 * Attaching through the browser socket makes agent-browser re-enable its
 * network capture. Fullscreen Escape needs its native key code; the
 * pinned CLI omits it, so the same page socket sends that key too. Other
 * fullscreen keys stay with the native CLI.
 */
export async function pressKey(
  session: string,
  args: readonly string[],
  context: PressContext,
): Promise<boolean> {
  if (args.at(0) !== "press") return false;
  const fullscreen = await context.run(["eval", "document.fullscreenElement !== null"], session);
  const isFullscreen = fullscreen.result === true;
  if (isFullscreen && (args.at(1) !== "Escape" || !FULLSCREEN_ESCAPE_CODES.has(process.platform)))
    return false;
  const page = await findPageTarget(session, context);
  const cdp = await pageSocket(session, page.webSocketDebuggerUrl, context.signal);
  for (const event of keyEvents(String(args.at(1)), isFullscreen)) {
    await cdp.send("Input.dispatchKeyEvent", event);
  }
  return true;
}
