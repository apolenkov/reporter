import { createFormatter, createTranslator, type NamespaceKeys, type NestedKeyOf } from "next-intl";

import type { AppLocale } from "./config";
import { loadedDictionary } from "./dictionaries/registry";
import type { Messages } from "./messages";

export type AppNamespace = NamespaceKeys<Messages, NestedKeyOf<Messages>>;

// Non-React helpers that produce UI copy resolve the same dictionaries by the
// active locale; callers keep their pure-function shape for tests.
export function createTranslatorFor<Namespace extends AppNamespace>(
  locale: AppLocale,
  namespace: Namespace,
): ReturnType<typeof createTranslator<Messages, Namespace>> {
  return createTranslator({ ...loadedDictionary(locale), namespace });
}

// Moments such as "saved at" follow the reader's clock. Calendar dates of a
// reporting period pass `timeZone: "UTC"` at the call site.
export function createFormatterFor(locale: AppLocale): ReturnType<typeof createFormatter> {
  return createFormatter({
    locale,
    timeZone: new Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
}
