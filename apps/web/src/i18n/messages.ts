// Both dictionaries at once: for server code and tests only. A browser module that imports this file downloads
// both languages; client code goes through ./dictionaries/registry.
import type { AppLocale } from "./config";
import { messages as enMessages } from "./dictionaries/en";
import { registerMessages } from "./dictionaries/registry";
import { type Messages, messages as ruMessages } from "./dictionaries/ru";

export type { Messages };

export const messagesByLocale: Readonly<Record<AppLocale, Messages>> = {
  ru: ruMessages,
  en: enMessages,
};

registerMessages("ru", ruMessages);
registerMessages("en", enMessages);

export function messagesForLocale(locale: AppLocale): Messages {
  return messagesByLocale[locale];
}
