// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";

import webTurbo from "../turbo.json";
import { webBuildEnv } from "./web-build";

const { isCheckout, gitStatus } = vi.hoisted(() => ({
  isCheckout: vi.fn<() => boolean>(),
  gitStatus: vi.fn<() => { status: number | null; stdout: string }>(),
}));
vi.mock("node:fs", () => ({ existsSync: isCheckout }));
vi.mock("node:child_process", () => ({ spawnSync: gitStatus }));

const revision = "fedcba98".repeat(5);
const head = `# branch.oid ${revision}\n# branch.head work-in-progress\n`;
const builtAt = new Date("2026-12-27T21:02:00.000Z");

beforeEach(() => {
  isCheckout.mockReturnValue(true);
});

it("rebuilds the web stamp even when committing an edit leaves all file contents unchanged", () => {
  expect(webTurbo.extends).toEqual(["//"]);
  expect(webTurbo.tasks.build.cache).toBe(false);
});

it.each([
  ["", ""],
  ["1 M. tracked.ts", "1"],
  ["1 .M tracked.ts", "1"],
  ["? private-filename.ts", "1"],
])("uses HEAD and only a flag for local changes (%s)", (status, changed) => {
  gitStatus.mockReturnValue({ status: 0, stdout: head + status });
  expect(webBuildEnv(".", "a".repeat(40), builtAt)).toEqual({
    WR_BUILD_STAMP: "fedcba98 · 28.12 00:02",
    WR_BUILD_CHANGED: changed,
  });
});

it("uses the supplied release revision in a source-only image", () => {
  isCheckout.mockReturnValue(false);
  expect(webBuildEnv(".", revision, builtAt)).toEqual({
    WR_BUILD_STAMP: "fedcba98 · 28.12 00:02",
    WR_BUILD_CHANGED: "",
  });
  expect(gitStatus).not.toHaveBeenCalled();
});

it.each([undefined, "snapshot", "fedcba98-branch", "a".repeat(41)])(
  "does not turn an unknown release into a version label (%s)",
  (release) => {
    isCheckout.mockReturnValue(false);
    expect(webBuildEnv(".", release, builtAt).WR_BUILD_STAMP).toBe("");
  },
);

it.each([
  { status: 1, stdout: head },
  { status: null, stdout: "" },
  { status: 0, stdout: "# branch.oid (initial)\n# branch.head main\n" },
])("reports an unreadable checkout as unknown even with an old version set", (result) => {
  gitStatus.mockReturnValue(result);
  expect(webBuildEnv(".", revision, builtAt)).toEqual({ WR_BUILD_STAMP: "", WR_BUILD_CHANGED: "" });
});
