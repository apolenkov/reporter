type Run = (args: readonly string[], session: string) => Promise<Record<string, unknown>>;

export async function noteOverlays(error: unknown, run: Run, session: string): Promise<void> {
  if (!(error instanceof Error)) return;
  const stdout = "stdout" in error ? String(error.stdout) : "";
  const ref = /Element '(@e\d+)' is covered by/u.exec(error.message + stdout)?.[1];
  if (ref) await noteClickPoint(error, ref, (args) => run(args, session));
}

/** Sample the original ref before another accessibility snapshot assigns new refs. */
export async function noteClickPoint(
  error: unknown,
  ref: string,
  run: (args: readonly string[]) => Promise<Record<string, unknown>>,
): Promise<void> {
  if (!(error instanceof Error) || error.name === "AbortError") return;
  try {
    const { text } = await run(["get", "text", ref]);
    const { x, y, width, height } = await run(["get", "box", ref]);
    if (
      typeof x !== "number" ||
      typeof width !== "number" ||
      typeof y !== "number" ||
      typeof height !== "number"
    )
      return;
    const script = `(() => {
      const hit = document.elementFromPoint(${x + width / 2}, ${y + height / 2});
      return { tag: hit?.tagName, id: hit?.id, className: hit?.getAttribute('class'),
        list: hit?.closest('li')?.parentElement?.tagName, toast: Boolean(hit?.closest('[data-sonner-toast]')) };
    })()`;
    const { result: hit } = await run(["eval", script]);
    Object.assign(error, {
      message: `${error.message}\nClick target and hit after failure: ${JSON.stringify({ ref, text, x, y, width, height, hit })}`,
    });
  } catch {
    // The original click failure is the one to report.
  }
}
