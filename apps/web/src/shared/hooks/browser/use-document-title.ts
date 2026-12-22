import { useLayoutEffect } from "react";

/**
 * Names the browser tab after loaded data, such as the period of a report.
 *
 * The router writes the route title again when the query string changes, for
 * example on a view mode switch, so the hook puts its own title back and keeps
 * the router's one for the moment the page closes. A layout effect stops the
 * watch before the next page writes its title. `null` leaves the route title alone.
 */
export function useDocumentTitle(title: string | null): void {
  useLayoutEffect(() => {
    if (title === null) return;
    const route = { title: document.title };
    const apply = () => {
      if (document.title === title) return;
      route.title = document.title;
      document.title = title;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      if (document.title === title) document.title = route.title;
    };
  }, [title]);
}
