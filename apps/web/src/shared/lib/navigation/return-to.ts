import { useEffect, useSyncExternalStore } from "react";

const RETURN_TO_STORAGE_KEY = "weeklyreport:returnTo";
const SIGNED_IN_STORAGE_KEY = "weeklyreport:signedIn";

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

/**
 * The session cookie leaves the browser with the session, so this mark is what tells an ended
 * session from a first visit. It holds no personal data and gives no access.
 */
export function rememberSignedIn(signedIn: boolean): void {
  try {
    if (signedIn) window.localStorage.setItem(SIGNED_IN_STORAGE_KEY, "1");
    else window.localStorage.removeItem(SIGNED_IN_STORAGE_KEY);
  } catch {
    // Storage is off: the sign-in page stays neutral, as on a first visit.
  }
}

function readSignedIn(): boolean {
  try {
    return window.localStorage.getItem(SIGNED_IN_STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

const subscribeToNothing = () => () => undefined;

/** Whether this browser was signed in and nothing has dropped that mark since. */
export function useWasSignedIn(): boolean {
  return useSyncExternalStore(subscribeToNothing, readSignedIn, () => false);
}

/**
 * A sign-out pressed before the page script is ready is posted by the browser itself and lands
 * on the plain sign-in address, where the mark is dropped. An ended session keeps its return
 * address, so it never arrives this way.
 */
export function useForgetSignedIn(signedOutOnPlainVisit: boolean): void {
  useEffect(() => {
    if (signedOutOnPlainVisit) rememberSignedIn(false);
  }, [signedOutOnPlainVisit]);
}
