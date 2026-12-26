import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { test } from "vitest";

test("demo and agent share the loopback adapter without starting a second store", () => {
  const dir = mkdtempSync(join(tmpdir(), "demo-command-"));
  try {
    const stub = '#!/bin/sh\necho "$PORT $API_HOST $API_URL $FRONTEND_URL $*"';
    for (const cmd of ["node", "pnpm"]) writeFileSync(join(dir, cmd), stub, { mode: 0o700 });
    const run = (...args: string[]) =>
      execFileSync("/bin/sh", ["scripts/feedback-demo.sh", ...args], {
        env: { PATH: dir },
        encoding: "utf8",
      }).trim();
    assert.equal(run(), "4747 127.0.0.1 http://127.0.0.1:4747 http://127.0.0.1:3000 dev:feedback");
    assert.match(
      run("mcp"),
      /server --mcp-only --http-url http:\/\/127\.0\.0\.1:4747\/api\/v1\/agentation$/u,
    );
    assert.throws(() => run("remote"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the production gate requires both trees and rejects either leak in nested output", () => {
  const dir = mkdtempSync(join(tmpdir(), "feedback-build-"));
  try {
    const check = () =>
      execFileSync(process.execPath, ["scripts/gates/environment/check-production.ts", dir], {
        stdio: "pipe",
      });
    assert.throws(check);
    for (const tree of ["static", "server"]) {
      mkdirSync(join(dir, tree, "chunks"), { recursive: true });
      writeFileSync(
        join(dir, tree, "chunks", "app.js"),
        'Agentation agentationSession 127.0.0.1 {"id":4747} {id:4747} localhost:47470',
      );
    }
    writeFileSync(
      join(dir, "server", "chunks", "app.js"),
      "Agentation /api/v1/agentation 127.0.0.1",
    );
    check();
    for (const tree of ["static", "server"]) {
      const file = join(dir, tree, "chunks", "app.js");
      [
        "data-agentation-toolbar",
        "data-feedback-toolbar",
        "data-agentation-portal",
        "data-agentation-styles",
        "agentation-rearrange-",
        "http://127.0.0.1:4747",
        "localhost:4747",
        "[::1]:4747",
        "demo.invalid:4747",
        ...(tree === "static" ? ["/api/v1/agentation"] : []),
      ].forEach((leak) => {
        writeFileSync(file, leak);
        assert.throws(check);
        writeFileSync(
          file,
          'Agentation agentationSession 127.0.0.1 {"id":4747} {id:4747} localhost:47470',
        );
        check();
      });
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Turbo forwards demo routing and Next restricts connections in development only", () => {
  const turbo = JSON.parse(readFileSync("turbo.json", "utf8")) as {
    tasks: { dev: { env: string[] } };
  };
  for (const name of ["API_HOST", "PORT", "API_URL", "WR_FEEDBACK_DEMO"]) {
    assert.ok(turbo.tasks.dev.env.includes(name), name);
  }
  const config = readFileSync("apps/web/next.config.ts", "utf8");
  assert.match(
    config,
    /process.env.NODE_ENV === "development" && process.env.WR_FEEDBACK_DEMO === "true"/u,
  );
  assert.ok(config.includes("connect-src http://127.0.0.1:3000 ws://127.0.0.1:3000"));
});
