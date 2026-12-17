import { cookies } from "next/headers";
import { getRequestConfig } from "next-intl/server";

import { LOCALE_COOKIE, resolveLocale } from "./config";
import { messagesByLocale } from "./messages";

// App Router resolves the request locale from the explicit cookie only; routes
// carry no locale segment and the browser language is ignored.
const requestConfig = getRequestConfig(async () => {
  const cookieStore = await cookies();
  const locale = resolveLocale(cookieStore.get(LOCALE_COOKIE)?.value);
  return {
    locale,
    messages: messagesByLocale[locale],
  };
});

export { requestConfig as default };
