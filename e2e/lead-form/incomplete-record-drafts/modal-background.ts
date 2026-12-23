import assert from "node:assert/strict";

import { command } from "../browser.js";

const DIALOG_TIMEOUT_MS = 10_000;
const DIALOG_POLL_MS = 200;

/**
 * Inject SPA navigation to test the leave guard. Behind a modal editor the
 * link is hidden; beside the non-modal short add form it stays reachable. The
 * toolbar keeps a second copy for narrow windows; only the drawn one counts.
 */
export async function injectSlidesNavigation(
  background: "hidden" | "reachable" = "hidden",
): Promise<void> {
  const hiddenExpected = background === "hidden";
  const state = await command([
    "eval",
    `(() => {
      const links = Array.from(document.querySelectorAll('[role="group"][aria-label="View mode"] a'))
        .filter(link => new URL(link.href).searchParams.get('mode') === 'slides')
        .filter(link => link.getClientRects().length > 0);
      const link = links[0];
      const hidden = Boolean(link?.closest('[inert], [aria-hidden="true"]'));
      if (links.length === 1 && hidden === ${hiddenExpected}) setTimeout(() => link.click(), 1500);
      return { links: links.length, hidden };
    })()`,
  ]);
  assert.deepEqual(state.result, { links: 1, hidden: hiddenExpected });
}

export async function waitForBrowserDialog(): Promise<Record<string, unknown>> {
  const deadline = Date.now() + DIALOG_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const dialog = await command(["dialog", "status"]);
    if (dialog.hasDialog === true) return dialog;
    await new Promise((resolve) => setTimeout(resolve, DIALOG_POLL_MS));
  }
  throw new Error("Expected navigation confirmation dialog");
}
