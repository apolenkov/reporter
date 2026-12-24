// Both dictionaries at once: for server code and tests only. A browser module that imports this file downloads
// both languages; client code goes through ./dictionaries/registry.
import type { AppLocale } from "./config";
import { messages as enCommon } from "./dictionaries/en";
import { messages as enAdmin } from "./dictionaries/en-admin";
import { registerMessages } from "./dictionaries/registry";
import { type Messages, messages as ruCommon } from "./dictionaries/ru";
import { messages as ruAdmin } from "./dictionaries/ru-admin";

export type { Messages };

const ruMessages: Messages = { ...ruCommon, ...ruAdmin };
const enMessages: Messages = { ...enCommon, ...enAdmin };

export const messagesByLocale: Readonly<Record<AppLocale, Messages>> = {
  ru: ruMessages,
  en: enMessages,
};

registerMessages("ru", ruMessages);
registerMessages("en", enMessages);

export function messagesForLocale(locale: AppLocale): Messages {
  return messagesByLocale[locale];
}
