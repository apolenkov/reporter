import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const check = vi.hoisted(() => vi.fn());

vi.mock("./seed-assistant-readiness.js", () => ({
  assertAssistantReadiness: check,
}));
vi.mock("../src/modules/search/index.js", () => ({}));
vi.mock("@prisma/adapter-pg", () => ({
  PrismaPg: function PrismaPg() {
    return {};
  },
}));
vi.mock("@prisma/client", async (importOriginal) => ({
  ...(await importOriginal()),
  PrismaClient: class {
    $disconnect = () => Promise.resolve();
  },
}));
vi.mock("pg", () => ({
  default: {
    Pool: class {
      end = () => Promise.resolve();
    },
  },
}));

const { argv, exitCode } = process;

/** The script runs on import, so each case loads a fresh copy of it. */
async function runCheck(): Promise<void> {
  process.argv = ["node", "assert-seed-assistant-readiness.ts", "full"];
  vi.resetModules();
  await import("./assert-seed-assistant-readiness.js");
}

describe("seed assistant readiness command", () => {
  beforeEach(() => {
    check.mockReset().mockResolvedValue([]);
    vi.stubEnv("DATABASE_URL", "postgresql://fixture.invalid/unused");
    vi.spyOn(console, "log").mockImplementation(() => undefined);
  });

  afterEach(() => {
    process.argv = argv;
    process.exitCode = exitCode;
    vi.unstubAllEnvs();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("refuses to pick a date of its own", async () => {
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    vi.stubEnv("SEED_REFERENCE_DATE", undefined);

    await runCheck();

    await vi.waitFor(() => {
      expect(error).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining(
            "SEED_REFERENCE_DATE is required",
          ) as unknown,
        }),
      );
    });
    expect(check).not.toHaveBeenCalled();
  });

  it("checks the weeks of the seed after Monday has started", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-14T00:00:00.000Z"));
    vi.stubEnv("SEED_REFERENCE_DATE", "2026-12-13T23:59:59.999Z");

    await runCheck();

    await vi.waitFor(() => {
      expect(check).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          now: new Date("2026-12-13T23:59:59.999Z"),
        }),
      );
    });
  });
});
