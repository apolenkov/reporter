import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

import { shortRevision } from "../src/shared/lib/runtime/short-revision";

const moscow = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "Europe/Moscow",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

function checkout(root: string) {
  // One snapshot of HEAD, index and working tree. Never export the status output.
  const result = spawnSync(
    "/usr/bin/git",
    [
      "--no-optional-locks",
      "status",
      "--porcelain=v2",
      "--branch",
      "--no-ahead-behind",
      "-unormal",
    ],
    { cwd: root, encoding: "utf8", timeout: 5000 },
  );
  if (result.status !== 0) return null;
  const lines = result.stdout.trimEnd().split("\n");
  const revision = shortRevision(lines[0]?.match(/^# branch\.oid (\w+)$/u)?.[1]);
  const changed = lines.some((line) => !line.startsWith("# "));
  return revision ? { revision, changed } : null;
}

export function webBuildEnv(
  root: string,
  release: string | undefined,
  builtAt = new Date(),
): { WR_BUILD_STAMP: string; WR_BUILD_CHANGED: string } {
  // The release Docker context has no .git directory. Its image tag is the exact revision.
  const build = existsSync(join(root, ".git"))
    ? checkout(root)
    : { revision: shortRevision(release), changed: false };
  return {
    WR_BUILD_STAMP: build?.revision
      ? `${build.revision} · ${moscow.format(builtAt).replace(",", "")}`
      : "",
    WR_BUILD_CHANGED: build?.changed ? "1" : "",
  };
}
