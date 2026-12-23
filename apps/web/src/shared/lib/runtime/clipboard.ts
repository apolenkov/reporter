/** Writes text to the clipboard; resolves to false where the browser refuses or has none. */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    const clipboard =
      typeof navigator === "undefined"
        ? undefined
        : (navigator as Navigator & { clipboard?: Clipboard }).clipboard;
    if (clipboard) {
      await clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fallthrough */
  }
  return false;
}
