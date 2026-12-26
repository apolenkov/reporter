export function readPosition(key: string | null): string | null {
  try {
    return key === null ? null : window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

export function rememberPosition(key: string | null, value: string): void {
  try {
    if (key !== null) window.sessionStorage.setItem(key, value);
  } catch {
    // A full or blocked store must leave the current page usable.
    return;
  }
}
