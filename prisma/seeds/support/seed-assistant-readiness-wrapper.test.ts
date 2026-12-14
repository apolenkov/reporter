import { fileURLToPath } from "node:url";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const spawnSync = vi.hoisted(() => vi.fn());

vi.mock("node:child_process", () => ({ spawnSync }));

import { assertAssistantReadiness } from "./seed-assistant-readiness.js";

describe("seed assistant readiness wrapper", () => {
  beforeEach(() => {
    spawnSync.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it("hands the check the instant of the seed process, not a later one", async () => {
    vi.stubEnv("SEED_REFERENCE_DATE", undefined);
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-13T23:59:59.999Z"));
    vi.resetModules();
    const seed = await import("./seed-assistant-readiness.js");
    spawnSync.mockReturnValue({ error: undefined, signal: null, status: 0 });

    vi.setSystemTime(new Date("2026-12-14T00:00:00.000Z"));
    seed.assertAssistantReadiness("full");

    expect(spawnSync).toHaveBeenCalledWith(
      process.execPath,
      expect.any(Array),
      expect.objectContaining({
        env: expect.objectContaining({
          SEED_REFERENCE_DATE: "2026-12-13T23:59:59.999Z",
        }) as unknown,
      }),
    );
  });

  it("rejects an invalid tier without starting a child process", () => {
    expect(() => assertAssistantReadiness("invalid")).toThrow(
      "Unknown seed readiness tier: invalid",
    );
    expect(spawnSync).not.toHaveBeenCalled();
  });

  it("propagates a failed API readiness process", () => {
    spawnSync.mockReturnValue({ error: undefined, signal: null, status: 1 });

    expect(() => assertAssistantReadiness("full")).toThrow("exit code 1");
    expect(spawnSync).toHaveBeenCalledWith(
      process.execPath,
      [
        "--import",
        import.meta.resolve("tsx"),
        fileURLToPath(
          new URL(
            "../../../apps/api/scripts/assert-seed-assistant-readiness.ts",
            import.meta.url,
          ),
        ),
        "full",
      ],
      expect.objectContaining({
        cwd: fileURLToPath(new URL("../../../", import.meta.url)),
        env: expect.objectContaining({
          TSX_TSCONFIG_PATH: fileURLToPath(
            new URL("../../../apps/api/tsconfig.json", import.meta.url),
          ),
        }) as unknown,
        shell: false,
        stdio: "inherit",
      }),
    );
  });
});
