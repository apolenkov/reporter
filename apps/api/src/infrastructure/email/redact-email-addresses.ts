import { errorMessage } from "../../lib/dev-auth-fence/error-message.js";

// RFC 5321 length limits; they also keep the match linear on long input.
const EMAIL_ADDRESS = /[^\s@<>()[\]:;,"]{1,64}@[^\s@<>()[\]:;,"]{1,255}/gu;

/** SMTP replies quote the recipient, and logs and stored errors must not keep it. */
export function redactEmailAddresses(text: string): string {
  return text.replaceAll(EMAIL_ADDRESS, "[redacted]");
}

function isStackFrame(line: string): boolean {
  return line.trimStart().startsWith("at ") && /:\d+\)?$/u.test(line);
}

/** Frames stay as they are: a versioned package path looks like an address. */
export function redactStack(stack: string): string {
  return stack
    .split("\n")
    .map((line) => (isStackFrame(line) ? line : redactEmailAddresses(line)))
    .join("\n");
}

function redactFields(error: Error): Record<string, string | number | boolean> {
  const fields: Record<string, string | number | boolean> = {};
  for (const [key, value] of Object.entries(error) as [string, unknown][]) {
    if (typeof value === "string") fields[key] = redactEmailAddresses(value);
    else if (typeof value === "number" || typeof value === "boolean") fields[key] = value;
  }
  return fields;
}

/**
 * A copy that is safe to log, store and report. It keeps the class, the name and
 * the scalar fields, because the queue decides on a retry by them. The cause and
 * other nested values are left out: nodemailer lists rejected recipients there.
 */
export function redactError(error: unknown): Error {
  const message = redactEmailAddresses(errorMessage(error));
  const clean = new Error(message);
  if (!(error instanceof Error)) return clean;
  Object.setPrototypeOf(clean, Object.getPrototypeOf(error) as object);
  return Object.assign(clean, redactFields(error), {
    name: error.name,
    message,
    stack: redactStack(error.stack ?? `${error.name}: ${message}`),
  });
}
