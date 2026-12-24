import { describe, expect, it } from "vitest";

import { redactEmailAddresses } from "./redact-email-addresses.js";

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
