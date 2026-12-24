import assert from "node:assert/strict";

import { command, getUrl } from "../browser.js";

const PHONE_WIDTH = 320;
const TABLET_WIDTH = 768;
const DESKTOP_WIDTH = 1440;
const AUDIT_WIDTHS = [PHONE_WIDTH, TABLET_WIDTH, DESKTOP_WIDTH] as const;

const DEFAULT_VIEWPORT = { width: 1280, height: 900 } as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function violationsOf(data: Record<string, unknown>): readonly unknown[] {
  const direct = data.violations;
  if (Array.isArray(direct)) return direct;
  const result = data.result;
  if (isRecord(result) && Array.isArray(result.violations)) return result.violations;
  throw new Error(
    `agent-browser a11y returned no violations array (data keys: ${Object.keys(data).join(", ")})`,
  );
}

function violationSummary(violations: readonly unknown[]): string {
  return JSON.stringify(
    violations.map((violation) =>
      isRecord(violation)
        ? {
            id: violation.id,
            impact: violation.impact,
            nodeCount: violation.nodeCount,
            help: violation.help,
          }
        : violation,
    ),
  );
}

async function recordTabTitle(
  label: string,
  titles: Map<string, string>,
  session?: string,
): Promise<void> {
  const pathname = new URL(await getUrl(session)).pathname;
  const { result } = await command(["eval", "document.title"], session);
  assert(typeof result === "string", `${label}: document.title must be a string`);
  const title = result.trim();
  assert(title.length > 0, `${label}: the browser tab title is empty`);
  const previous = titles.get(pathname);
  if (previous !== undefined) {
    assert.equal(title, previous, `${label}: the tab title changed for ${pathname}`);
    return;
  }
  const conflict = [...titles].find(([, known]) => known === title);
  assert.equal(
    conflict?.[0],
    undefined,
    `${label}: the tab title ${JSON.stringify(title)} is already used by ${conflict?.[0] ?? "another route"}`,
  );
  titles.set(pathname, title);
}

/** Any caller that runs agent-browser commands can share the axe-core pass/fail rule. */
export type BrowserCommandRunner = (args: readonly string[]) => Promise<Record<string, unknown>>;

export async function auditAccessibilityWith(
  label: string,
  run: BrowserCommandRunner,
): Promise<void> {
  const data = await run(["a11y"]);
  const violations = violationsOf(data);
  assert.equal(
    violations.length,
    0,
    `${label}: axe-core violations: ${violationSummary(violations)}`,
  );
}

async function auditAccessibility(label: string, session?: string): Promise<void> {
  await auditAccessibilityWith(label, (args) => command(args, session));
}

async function assertNoHorizontalScroll(
  label: string,
  width: number,
  session?: string,
): Promise<void> {
  await command(["set", "viewport", String(width), "900"], session);
  const { result } = await command(
    [
      "eval",
      `(() => {
        const root = document.documentElement;
        const scrollWidth = Math.max(root.scrollWidth, document.body.scrollWidth);
        return scrollWidth > root.clientWidth
          ? { clientWidth: root.clientWidth, scrollWidth, bodyScrollWidth: document.body.scrollWidth }
          : null;
      })()`,
    ],
    session,
  );
  assert.equal(
    result,
    null,
    `${label}: horizontal scroll at ${width}px: ${JSON.stringify(result)}`,
  );
}

export interface AuditScreenOptions {
  readonly label: string;
  readonly titles: Map<string, string>;
  readonly session?: string | undefined;
}

/**
 * Checks the current screen with axe-core (agent-browser's embedded engine),
 * its browser tab title and the three required widths without sideways scroll.
 */
export async function auditScreen({ label, titles, session }: AuditScreenOptions): Promise<void> {
  await recordTabTitle(label, titles, session);
  await auditAccessibility(label, session);
  try {
    for (const width of AUDIT_WIDTHS) {
      await assertNoHorizontalScroll(label, width, session);
    }
  } finally {
    await command(
      ["set", "viewport", String(DEFAULT_VIEWPORT.width), String(DEFAULT_VIEWPORT.height)],
      session,
    );
  }
}
