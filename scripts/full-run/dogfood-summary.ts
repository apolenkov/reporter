import { join } from "node:path";

import { text } from "./logs.ts";
import type { RunDir } from "./procedures/run-dir.ts";

const STUCK_LIMIT = 0.6;
const EVENT_TEXT_MAX = 120;

interface JevStep {
  executed_action?: unknown;
  stuck?: unknown;
  goal_done?: unknown;
}

function leftPageSignal(doc: Record<string, unknown>, startPath: string): string[] {
  const finalUrl = text(doc.final_url);
  if (!finalUrl) return [];
  const finalPath = new URL(finalUrl).pathname;
  return finalPath === startPath.split("?")[0] ? [] : [`left the page for ${finalPath}`];
}

function consoleSignal(consoleEvents: unknown): string[] {
  const events = Array.isArray(consoleEvents) ? (consoleEvents as Record<string, unknown>[]) : [];
  const failures = events.filter(
    (e) => e.type !== "log" && !text(e.text).includes("net::ERR_ABORTED"),
  );
  if (failures.length === 0) return [];
  const first = text(failures[0]?.text).slice(0, EVENT_TEXT_MAX);
  return [`${String(failures.length)} console events, first: ${first}`];
}

/**
 * Second-judge signals from one Jev run. Jev is an action model and returns no prose verdict, so
 * the signals are what it did: it navigated away, clicked, got stuck, or saw failing requests.
 * Every signal is a lead to check against the screenshot, never a verdict.
 */
export function jevSignals(raw: string, startPath: string): string[] {
  const doc = JSON.parse(raw) as Record<string, unknown>;
  const signals: string[] = [];
  const steps = Array.isArray(doc.steps) ? (doc.steps as JevStep[]) : [];
  const clicks = steps.map((s) => text(s.executed_action)).filter((a) => a.startsWith("click"));
  if (clicks.length > 0) signals.push(`clicked ${clicks.join(", ")}`);
  signals.push(...leftPageSignal(doc, startPath));
  const stuck = Math.max(0, ...steps.map((s) => Number(s.stuck) || 0));
  if (stuck >= STUCK_LIMIT) signals.push(`stuck ${stuck.toFixed(2)}`);
  signals.push(...consoleSignal(doc.console_events));
  if (doc.degraded === true) signals.push("jev degraded");
  return signals;
}

function jevCell(run: RunDir, reportPath: string, page: string): string {
  try {
    const found = jevSignals(run.read(reportPath), page);
    return found.length > 0 ? found.join("; ") : "none";
  } catch {
    return "Jev output unreadable";
  }
}

function pageRow(run: RunDir, columns: readonly string[]): string {
  const [role = "", page = "", verdict = "", detail = "", jev = "-"] = columns;
  const signals = jev === "-" ? "no Jev run" : jevCell(run, join("dogfood", role, jev), page);
  return `| ${role} | \`${page}\` | ${verdict} | ${detail} | ${signals} |`;
}

/** Section of report.md for the human-like pass written by dogfood.ts. */
export function dogfoodSection(run: RunDir): string[] {
  if (!run.exists("dogfood/summary.tsv")) return ["", "## 10. Human-like pass", "", "_not run_"];
  const rows = run
    .read("dogfood/summary.tsv")
    .split("\n")
    .slice(1)
    .filter(Boolean)
    .map((l) => l.split("\t"));
  const lines = rows.map((columns) => pageRow(run, columns));
  return [
    "",
    "## 10. Human-like pass",
    "",
    "Evidence: `dogfood/` (screenshot, snapshot, console and page errors per page; Jev JSON and screenshot). PASS rests on the snapshot and page errors; Jev signals are leads to check against the screenshot.",
    "",
    "| Role | Page | Verdict | Detail | Jev signals |",
    "| --- | --- | --- | --- | --- |",
    ...lines,
    ...(run.exists("dogfood/dogfood-notes.md")
      ? ["", run.read("dogfood/dogfood-notes.md").trim()]
      : []),
  ];
}
