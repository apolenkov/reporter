// listMessages is thin (no retry); call-sites that wait use pollForMessage.
// Optional MAILPIT_API_URL points isolated lanes at their own Mailpit; unset
// keeps the shared CI/local default.
export function mailpitBase(): string {
  return process.env.MAILPIT_API_URL ?? "http://localhost:8025";
}

function messagesUrl(): string {
  return `${mailpitBase()}/api/v1/messages`;
}

/** A Mailpit health probe waiting longer than this is a Mailpit that is not up. */
const HEALTH_CHECK_TIMEOUT_MS = 2000;

export async function isMailpitUp(): Promise<boolean> {
  try {
    const res = await fetch(messagesUrl(), {
      signal: AbortSignal.timeout(HEALTH_CHECK_TIMEOUT_MS),
    });
    return res.ok;
  } catch {
    return false;
  }
}

interface MailpitAddress {
  Name: string;
  Address: string;
}

export interface MailpitMessage {
  ID: string;
  MessageID: string;
  Subject: string;
  From: MailpitAddress;
  To: MailpitAddress[];
  Cc: MailpitAddress[] | null;
  Snippet: string;
  Created: string;
}

interface MailpitMessagesResponse {
  total: number;
  messages?: MailpitMessage[];
}

async function listMessages(signal: AbortSignal): Promise<MailpitMessage[]> {
  const res = await fetch(messagesUrl(), { signal });
  if (!res.ok) throw new Error(`Mailpit GET failed: ${res.status}`);
  const body = (await res.json()) as MailpitMessagesResponse;
  return body.messages ?? [];
}

interface PollWindow {
  readonly deadline: number;
  readonly intervalMs: number;
  readonly signal: AbortSignal;
}

async function findBeforeDeadline(
  recipientEmail: string,
  { deadline, intervalMs, signal }: PollWindow,
): Promise<MailpitMessage | null> {
  while (Date.now() < deadline) {
    const all = await listMessages(signal);
    if (Date.now() >= deadline) return null;
    const match = all.find((m) => m.To.some((addr) => addr.Address === recipientEmail));
    if (match) return match;
    await new Promise((resolve) =>
      setTimeout(resolve, Math.min(intervalMs, deadline - Date.now())),
    );
  }
  return null;
}

/** Poll defaults: a message usually lands within three seconds, checked every tenth. */
const DEFAULT_POLL_TIMEOUT_MS = 3000;
const DEFAULT_POLL_INTERVAL_MS = 100;

export async function pollForMessage(
  recipientEmail: string,
  timeoutMs = DEFAULT_POLL_TIMEOUT_MS,
  intervalMs = DEFAULT_POLL_INTERVAL_MS,
): Promise<MailpitMessage | null> {
  const deadline = Date.now() + timeoutMs;
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, timeoutMs);
  const pollWindow = { deadline, intervalMs, signal: controller.signal };
  try {
    return await findBeforeDeadline(recipientEmail, pollWindow);
  } catch (error) {
    if (controller.signal.aborted) return null;
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
