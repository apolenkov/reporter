import assert from "node:assert/strict";
import test from "node:test";

import { awaitSocketOpen, commandSender } from "./cdp-command.js";

void test("an already cancelled CDP connection rejects even if the socket opens", async () => {
  const socket = new EventTarget();
  const reason = new Error("cancelled before connecting");
  const pending = awaitSocketOpen(socket, AbortSignal.abort(reason));
  socket.dispatchEvent(new Event("open"));
  await assert.rejects(pending, reason);
});

function harness(onSend?: () => void) {
  const events = new EventTarget();
  const sent: string[] = [];
  const send = commandSender({
    addEventListener: events.addEventListener.bind(events),
    send(data) {
      onSend?.();
      sent.push(data);
    },
  });
  return {
    send,
    sent,
    events,
    receive(data: string): void {
      events.dispatchEvent(new MessageEvent("message", { data }));
    },
  };
}

void test("CDP command sender rejects malformed JSON instead of throwing from the message listener", async () => {
  const connection = harness();
  const pending = connection.send("Input.dispatchKeyEvent", {});
  const rejected = assert.rejects(pending, /Malformed CDP reply/u);
  assert.doesNotThrow(() => {
    connection.receive("{");
  });
  await rejected;
});

void test("CDP command sender does not mistake a malformed error object for success", async () => {
  const connection = harness();
  const pending = connection.send("Input.dispatchKeyEvent", {});
  const rejected = assert.rejects(pending, /Malformed CDP reply/u);
  connection.receive('{"id":1,"error":{}}');
  await rejected;
});

void test("CDP command sender pairs replies with pending commands and ignores notifications", async () => {
  const connection = harness();
  const first = connection.send("Input.dispatchKeyEvent", {});
  const second = connection.send("Input.dispatchKeyEvent", {});
  const rejected = assert.rejects(second, /Input\.dispatchKeyEvent: synthetic failure/u);
  assert.deepEqual(
    connection.sent.map((message) => {
      const decoded: unknown = JSON.parse(message);
      return decoded;
    }),
    [
      { id: 1, method: "Input.dispatchKeyEvent", params: {} },
      { id: 2, method: "Input.dispatchKeyEvent", params: {} },
    ],
  );
  connection.receive('{"method":"Page.frameNavigated","params":{}}');
  connection.receive('{"id":99,"result":{}}');
  connection.receive('{"id":2,"error":{"message":"synthetic failure"}}');
  await rejected;
  connection.receive('{"id":2,"result":{}}');
  connection.receive('{"id":1,"result":{}}');
  await first;
});

void test("CDP command sender rejects invalid response ids and incomplete replies", async () => {
  for (const data of ['{"id":"1","result":{}}', '{"id":1}', '{"id":1,"result":null}']) {
    const connection = harness();
    const pending = connection.send("Input.dispatchKeyEvent", {});
    const rejected = assert.rejects(pending, /Malformed CDP reply/u);
    connection.receive(data);
    await rejected;
  }
});

void test("CDP command sender fails all pending commands after a broken protocol message", async () => {
  const connection = harness();
  const first = assert.rejects(connection.send("First", {}), /First: Malformed CDP reply/u);
  const second = assert.rejects(connection.send("Second", {}), /Second: Malformed CDP reply/u);
  connection.receive("null");
  await Promise.all([first, second]);
});

void test("CDP command sender normalizes a synchronous non-Error send failure", async () => {
  const failure: unknown = "synthetic send failure";
  const connection = harness(() => {
    throw failure;
  });
  await assert.rejects(connection.send("Input.dispatchKeyEvent", {}), {
    name: "Error",
    message: "CDP send failed",
    cause: failure,
  });
});

for (const event of ["close", "error"]) {
  void test(`CDP ${event} rejects every pending and later command`, async () => {
    const connection = harness();
    const first = assert.rejects(connection.send("First", {}), /First: CDP socket/u);
    const second = assert.rejects(connection.send("Second", {}), /Second: CDP socket/u);
    connection.events.dispatchEvent(new Event(event));
    connection.receive('{"id":1,"result":{}}');
    connection.receive('{"id":2,"result":{}}');
    await Promise.all([first, second]);
    await assert.rejects(connection.send("Later", {}), /Later: CDP socket/u);
    assert.equal(connection.sent.length, 2);
  });
}

void test("CDP returns target results and forwards the attached session", async () => {
  const connection = harness();
  const result = connection.send("Target.getTargets", {}, "page");
  connection.receive('{"id":1,"result":{"targetInfos":[]}}');
  assert.deepEqual(await result, { targetInfos: [] });
  assert.match(connection.sent.join(""), /"sessionId":"page"/u);
});

void test("an ambiguous error and result reject every pending reply without completing either", async () => {
  const connection = harness();
  const first = assert.rejects(connection.send("First", {}), /First: Malformed CDP reply/u);
  const second = assert.rejects(connection.send("Second", {}), /Second: Malformed CDP reply/u);
  connection.receive('{"id":2,"result":{},"error":{"message":"ambiguous"}}');
  await Promise.all([first, second]);
});

void test("CDP matches two outstanding results by id even when method labels differ", async () => {
  const connection = harness();
  const first = connection.send("First", {});
  const second = connection.send("Second", {});
  connection.receive('{"method":"First","params":{}}');
  connection.receive('{"id":2,"method":"First","result":{"label":"two"}}');
  connection.receive('{"id":2,"result":{"label":"duplicate"}}');
  connection.receive('{"id":1,"method":"Second","result":{"label":"one"}}');
  assert.deepEqual(await Promise.all([first, second]), [{ label: "one" }, { label: "two" }]);
});
