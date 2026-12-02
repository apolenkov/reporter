const SCRIPT = `JSON.stringify({
  viewport: [innerWidth, innerHeight],
  items: Array.from(document.querySelectorAll('li'))
    .filter(item => item.closest('[data-sonner-toaster]') || ['fixed', 'sticky'].includes(getComputedStyle(item).position) || ['fixed', 'sticky'].includes(getComputedStyle(item.parentElement).position))
    .map(item => item.outerHTML.slice(0, 240)),
})`;

/** Names what sits over a blocked click, so a CI-only overlap is diagnosable from the log. */
export async function noteOverlays(
  error: unknown,
  run: (
    args: readonly string[],
    session: string,
  ) => Promise<Record<string, unknown>>,
  session: string,
): Promise<void> {
  if (!(error instanceof Error)) return;
  const stdout = "stdout" in error ? String(error.stdout) : "";
  if (!`${error.message}${stdout}`.includes("is covered by")) return;
  try {
    error.message += `\nOverlays: ${String((await run(["eval", SCRIPT], session)).result)}`;
  } catch {
    // The original click failure is the one to report.
  }
}
