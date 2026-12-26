import assert from "node:assert/strict";
import test from "node:test";

import { keyEvents, pressKey, releasePressSocket } from "../../lead-form/overview/press.js";

void test("ordinary key events never carry a native virtual key code", () => {
  for (const spec of ["Escape", "ArrowDown", "Control+Enter", "f", "Space"]) {
    for (const event of keyEvents(spec)) {
      assert.equal("nativeVirtualKeyCode" in event, false, spec);
    }
  }
});

void test("character keys type text and chords stay raw", () => {
  const [typed] = keyEvents("f");
  assert.deepEqual(
    { type: typed.type, text: typed.text, modifiers: typed.modifiers },
    { type: "keyDown", text: "f", modifiers: 0 },
  );
  const [chord, release] = keyEvents("Control+Enter");
  assert.deepEqual(
    { type: chord.type, text: chord.text, modifiers: chord.modifiers },
    { type: "rawKeyDown", text: undefined, modifiers: 2 },
  );
  assert.equal(release.type, "keyUp");
});

void test("digits type their text", () => {
  const [typed] = keyEvents("7");
  assert.deepEqual(
    { code: typed.code, vk: typed.windowsVirtualKeyCode, text: typed.text },
    { code: "Digit7", vk: 55, text: "7" },
  );
});

void test("editing keys carry commands and Shift extends the selection", () => {
  assert.deepEqual(keyEvents("Backspace")[0].commands, ["deleteBackward"]);
  assert.deepEqual(keyEvents("Shift+Home")[0].commands, [
    "moveToBeginningOfLineAndModifySelection",
  ]);
});

void test("unsupported keys and modifiers are rejected", () => {
  assert.throws(() => keyEvents("F13"), /Unsupported E2E key/u);
  assert.throws(() => keyEvents("Hyper+a"), /Unsupported E2E key modifier/u);
});

function assertNoFullscreenNativeCode(spec: string): void {
  for (const event of keyEvents(spec, true)) {
    assert.equal("nativeVirtualKeyCode" in event, false, spec);
  }
}

void test("fullscreen Escape carries the native browser key code on Linux and macOS", () => {
  for (const [platform, code] of [
    ["linux", 9],
    ["darwin", 53],
    ["win32", undefined],
  ] as const) {
    for (const event of keyEvents("Escape", true, platform)) {
      assert.equal(event.nativeVirtualKeyCode, code);
      assert.equal(event.windowsVirtualKeyCode, 27);
    }
  }
  for (const spec of ["f", "Control+Escape", "Shift+Escape", "Enter"]) {
    assertNoFullscreenNativeCode(spec);
  }
});

void test("press rejects early close and replaces a closed page socket", async (t) => {
  const sockets: { close: () => void }[] = [];
  function pageSocket() {
    const socket = Object.assign(new EventTarget(), {
      readyState: 1,
      close() {
        socket.readyState = 3;
      },
      send(data: string) {
        assert.equal(socket.readyState, 1);
        const { id } = JSON.parse(data) as { id: number };
        socket.dispatchEvent(
          new MessageEvent("message", { data: JSON.stringify({ id, result: {} }) }),
        );
      },
    });
    sockets.push(socket);
    const early = sockets.length === 1;
    queueMicrotask(() => socket.dispatchEvent(new Event(early ? "close" : "open")));
    return socket;
  }
  Object.assign(pageSocket, { OPEN: 1 });
  const original = globalThis.WebSocket;
  Object.assign(globalThis, { WebSocket: pageSocket });
  t.after(() => {
    releasePressSocket("fixture");
    globalThis.WebSocket = original;
  });
  t.mock.method(globalThis, "fetch", () =>
    Response.json([{ type: "page", webSocketDebuggerUrl: "ws://localhost/page" }]),
  );
  const press = () =>
    pressKey("fixture", ["press", "f"], {
      signal: AbortSignal.timeout(2000),
      run: () => Promise.resolve({ url: "about:blank", cdpUrl: "ws://localhost" }),
    });
  await assert.rejects(press(), /CDP connect/u);
  await press();
  await press();
  assert.equal(sockets.length, 2);
  sockets.at(-1)?.close();
  await press();
  assert.equal(sockets.length, 3);
});
