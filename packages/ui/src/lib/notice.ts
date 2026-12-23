const NOTICE_SELECTOR = "[data-sonner-toaster], [data-notice]";

/** A press on a message above the page, which must not dismiss the layer under it. */
export function isOnNotice({ target }: Pick<Event, "target">): boolean {
  return target instanceof Element && target.closest(NOTICE_SELECTOR) !== null;
}
