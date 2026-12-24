import { UnrecoverableError } from "bullmq";
import { describe, expect, it } from "vitest";

import { redactEmailAddresses, redactError } from "./redact-email-addresses.js";

describe("redactEmailAddresses", () => {
  it.each([
    [
      "550 5.1.1 <lead.one+week@mail.example.test>: Recipient address rejected",
      "550 5.1.1 <[redacted]>: Recipient address rejected",
    ],
    ["rejected: a@example.test, b@example.test", "rejected: [redacted], [redacted]"],
    ["rejected: иван@пример.рф", "rejected: [redacted]"],
  ])("removes every address from %s", (text, expected) => {
    expect(redactEmailAddresses(text)).toBe(expected);
  });

  it("keeps a message without an address", () => {
    const text = "connect ECONNREFUSED 127.0.0.1:1025";
    expect(redactEmailAddresses(text)).toBe(text);
  });
});

const ADDRESS = "lead@example.test";

describe("redactError", () => {
  it("cleans the message, the stack and the fields and leaves nested values out", () => {
    const smtpError = Object.assign(
      new Error(`550 <${ADDRESS}>: rejected`, { cause: new Error(ADDRESS) }),
      { code: "EENVELOPE", responseCode: 550, response: `550 <${ADDRESS}>`, rejected: [ADDRESS] },
    );

    const clean = redactError(smtpError);

    expect(clean.message).toBe("550 <[redacted]>: rejected");
    expect(clean.stack).toContain("Error: 550 <[redacted]>: rejected\n");
    expect(clean.stack).not.toContain(ADDRESS);
    expect(clean).toMatchObject({
      code: "EENVELOPE",
      responseCode: 550,
      response: "550 <[redacted]>",
    });
    expect(clean).not.toHaveProperty("cause");
    expect(clean).not.toHaveProperty("rejected");
  });

  it("keeps the class and the name that stop the queue from retrying", () => {
    const clean = redactError(new UnrecoverableError(`refused ${ADDRESS}`));

    expect(clean).toBeInstanceOf(UnrecoverableError);
    expect(clean.name).toBe("UnrecoverableError");
    expect(clean.message).toBe("refused [redacted]");
  });

  it("keeps a name that was set on a plain error", () => {
    const error = new Error("refused");
    Object.defineProperty(error, "name", { value: "UnrecoverableError", enumerable: false });

    expect(redactError(error).name).toBe("UnrecoverableError");
  });

  it("keeps the package paths of the stack frames", () => {
    const frame =
      "    at send (/app/node_modules/.pnpm/mailer@1.2.3/node_modules/mailer/index.js:4:2)";
    const error = new Error(ADDRESS);
    error.stack = `Error: ${ADDRESS}\n${frame}`;

    expect(redactError(error).stack).toBe(`Error: [redacted]\n${frame}`);
  });

  it("cleans a reply line that only looks like a stack frame", () => {
    const error = new Error("rejected");
    error.stack = `Error: rejected\nat ${ADDRESS} port 1:25`;

    expect(redactError(error).stack).toBe("Error: rejected\nat [redacted] port 1:25");
  });

  it("turns a thrown value that is not an error into a clean one", () => {
    expect(redactError(`refused ${ADDRESS}`).message).toBe("refused [redacted]");
  });
});
