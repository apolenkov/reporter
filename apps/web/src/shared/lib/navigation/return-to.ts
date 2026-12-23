const RETURN_TO_STORAGE_KEY = "weeklyreport:returnTo";

/**
 * The identity provider answers to a fixed address without the page the reader came from, so the
 * tab remembers it for the way back. An empty path forgets an earlier one.
 */
export function rememberReturnTo(path: string | null): void {
  try {
    if (path === null) window.sessionStorage.removeItem(RETURN_TO_STORAGE_KEY);
    else window.sessionStorage.setItem(RETURN_TO_STORAGE_KEY, path);
  } catch {
    // Storage is off: sign-in still works and opens the home page.
  }
}

/** Reads the remembered page once. The value is untrusted: pass it through `sanitizeNext`. */
export function takeReturnTo(): string | null {
  try {
    const path = window.sessionStorage.getItem(RETURN_TO_STORAGE_KEY);
    window.sessionStorage.removeItem(RETURN_TO_STORAGE_KEY);
    return path;
  } catch {
    return null;
  }
}
