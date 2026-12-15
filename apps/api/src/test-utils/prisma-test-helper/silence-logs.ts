import { Logger } from "@nestjs/common";
import type { Mock } from "vitest";
import { onTestFinished, vi } from "vitest";

// Call inside it() only — spy auto-restores on test finish (never beforeAll).
export function silenceStderr(): Mock<{
  (buffer: Uint8Array | string, cb?: (err?: Error | null) => void): boolean;
  (str: Uint8Array | string, encoding?: BufferEncoding, cb?: (err?: Error | null) => void): boolean;
}> {
  const spy = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
  onTestFinished(() => {
    spy.mockRestore();
  });
  return spy;
}

// Nest Logger writes to stdout — mock prototype methods, auto-restore on finish.
export function silenceNestLogger(): {
  error: Mock<typeof Logger.prototype.error>;
  warn: Mock<typeof Logger.prototype.warn>;
} {
  const error = vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
  const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
  onTestFinished(() => {
    error.mockRestore();
    warn.mockRestore();
  });
  return { error, warn };
}
