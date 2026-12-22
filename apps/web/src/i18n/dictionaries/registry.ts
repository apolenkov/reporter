import type { AppLocale } from "../config";
import type { Messages } from "./ru";

// Each dictionary is a chunk of its own: a reader downloads only the language in use.
const LOADERS: Readonly<Record<AppLocale, () => Promise<{ readonly messages: Messages }>>> = {
  ru: () => import("./ru"),
  en: () => import("./en"),
};

interface Dictionary {
  readonly locale: AppLocale;
  readonly messages: Messages;
}

interface Registry {
  readonly loaded: Map<AppLocale, Messages>;
  readonly pending: Map<AppLocale, Promise<Messages>>;
}

// One per JavaScript realm, so tests that reset the module graph keep the dictionaries.
function realmRegistry(): Registry {
  const realm = globalThis as { weeklyreportDictionaries?: Registry | undefined };
  realm.weeklyreportDictionaries ??= { loaded: new Map(), pending: new Map() };
  return realm.weeklyreportDictionaries;
}

const registry = realmRegistry();

export function registerMessages(locale: AppLocale, messages: Messages): void {
  registry.loaded.set(locale, messages);
  // Marked as fulfilled, so React's `use` answers at once. The provider must call `use` on every render: a render
  // that skips it after suspending is an error in React.
  const known = registry.pending.get(locale) ?? Promise.resolve(messages);
  registry.pending.set(locale, Object.assign(known, { status: "fulfilled", value: messages }));
}

export function messagesIfLoaded(locale: AppLocale): Messages | undefined {
  return registry.loaded.get(locale);
}

/**
 * The same promise for every caller, as React's `use` needs. A failed one stays too: a new promise on each
 * render would ask for the chunk without end. `forgetFailedLoad` lets a later choice try again.
 */
export function loadMessages(locale: AppLocale): Promise<Messages> {
  const cached = registry.pending.get(locale);
  if (cached !== undefined) return cached;
  const load = LOADERS[locale]().then(({ messages }) => {
    registerMessages(locale, messages);
    return messages;
  });
  registry.pending.set(locale, load);
  return load;
}

export function forgetFailedLoad(locale: AppLocale): void {
  registry.pending.delete(locale);
}

/**
 * The dictionary for code outside React. A browser holds one language, so a helper called without the reader's
 * locale answers in the loaded one.
 */
export function loadedDictionary(locale: AppLocale): Dictionary {
  const messages = registry.loaded.get(locale);
  if (messages !== undefined) return { locale, messages };
  const [first] = registry.loaded;
  if (first === undefined) throw new Error("no dictionary is loaded yet");
  return { locale: first[0], messages: first[1] };
}
