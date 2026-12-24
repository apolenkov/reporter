import { useLayoutEffect } from "react";

import { type AppLocale, LOCALES } from "../config";
import { messagesIfLoaded } from "./registry";
import type { Messages } from "./ru";

const pageTitles = ({ nav, adminCore }: Messages): Readonly<Record<string, string>> => {
  const sections = Object.entries(adminCore.tabs).map(([tab, section]) => [
    `admin.${tab}`,
    nav.pages.adminSection.replace("{section}", () => section),
  ]);
  return { ...nav.pages, ...(Object.fromEntries(sections) as Readonly<Record<string, string>>) };
};

/** The tab title in `to` when it names a route in `from`; any other title stays as it is. */
function translateTitle(title: string, from: Messages, to: Messages): string {
  // The root layout puts " · organization" after the name of the route.
  const [page = "", ...organization] = title.split(" · ");
  const key = Object.entries(pageTitles(from)).find(([, text]) => text === page)?.[0];
  return [(key === undefined ? undefined : pageTitles(to)[key]) ?? page, ...organization].join(
    " · ",
  );
}

/**
 * Keeps the server's route title in the language on screen. Asking the server again is not an option: when
 * `router.refresh()` fails, Next.js reloads the page and unsaved text is lost. The watch covers titles that the
 * router restores from its cache on the way back.
 */
export function useRouteTitleLanguage(locale: AppLocale, messages: Messages): void {
  useLayoutEffect(() => {
    const apply = () => {
      const title = LOCALES.filter((other) => other !== locale).reduce((current, other) => {
        const known = messagesIfLoaded(other);
        return known === undefined ? current : translateTitle(current, known, messages);
      }, document.title);
      if (document.title !== title) document.title = title;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
    };
  }, [locale, messages]);
}
