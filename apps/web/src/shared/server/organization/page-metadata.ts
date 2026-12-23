import type { Metadata } from "next";
import { getLocale } from "next-intl/server";

import { resolveLocale } from "../../../i18n/config";
import type { Messages } from "../../../i18n/messages";
import { messagesForLocale } from "../../../i18n/messages";

type PageKey = Exclude<keyof Messages["nav"]["pages"], "adminSection">;

/**
 * Title of one route in the interface language; the root layout appends the
 * organization. Route titles must differ, see `page-titles.test.ts`.
 */
export const pageMetadata = (page: PageKey) => async (): Promise<Metadata> => {
  const locale = resolveLocale(await getLocale());
  return { title: messagesForLocale(locale).nav.pages[page] };
};
