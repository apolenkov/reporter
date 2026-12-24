import type { AppLocale } from "../config";
import type { Messages } from "./ru";

/** A page downloads "common"; /admin needs "admin" as well, which includes it. */
export type MessagesPart = "common" | "admin";

type Chunk = () => Promise<{ readonly messages: object }>;

// Each dictionary part is a chunk of its own: a reader downloads only what is on screen.
const LOADERS: Readonly<Record<AppLocale, Readonly<Record<MessagesPart, Chunk>>>> = {
  ru: { common: () => import("./ru"), admin: () => import("./ru-admin") },
  en: { common: () => import("./en"), admin: () => import("./en-admin") },
};

type PartKey = `${MessagesPart}:${AppLocale}`;

interface Dictionary {
  readonly locale: AppLocale;
  readonly messages: Messages;
}

interface Registry {
  readonly loaded: Map<AppLocale, Messages>;
  readonly pending: Map<PartKey, Promise<Messages>>;
  readonly ready: Set<PartKey>;
  readonly failed: Set<PartKey>;
}

// One per JavaScript realm, so tests that reset the module graph keep the dictionaries.
function realmRegistry(): Registry {
  const realm = globalThis as { weeklyreportDictionaries?: Registry | undefined };
  realm.weeklyreportDictionaries ??= {
    loaded: new Map(),
    pending: new Map(),
    ready: new Set(),
    failed: new Set(),
  };
  return realm.weeklyreportDictionaries;
}

const registry = realmRegistry();

// Marked as fulfilled, so React's `use` answers at once. The provider must call `use` on every render: a render
// that skips it after suspending is an error in React.
function markReady(key: PartKey, messages: Messages): void {
  const known = registry.pending.get(key) ?? Promise.resolve(messages);
  registry.pending.set(key, Object.assign(known, { status: "fulfilled", value: messages }));
  registry.ready.add(key);
}

/** For server code and tests, which hold the whole dictionary. */
export function registerMessages(locale: AppLocale, messages: Messages): void {
  registry.loaded.set(locale, messages);
  markReady(`common:${locale}`, messages);
  markReady(`admin:${locale}`, messages);
}

export function messagesIfLoaded(
  locale: AppLocale,
  part: MessagesPart = "common",
): Messages | undefined {
  return registry.ready.has(`${part}:${locale}`) ? registry.loaded.get(locale) : undefined;
}

// A page outside /admin holds no administration texts, though the type says the whole dictionary;
// ./admin-boundary.test.ts keeps such code from asking for them.
function addChunk(locale: AppLocale, part: MessagesPart, chunk: object): Messages {
  const messages = { ...registry.loaded.get(locale), ...chunk } as Messages;
  registry.loaded.set(locale, messages);
  markReady(`${part}:${locale}`, messages);
  return messages;
}

async function fetchPart(locale: AppLocale, part: MessagesPart): Promise<Messages> {
  if (part === "common") return addChunk(locale, part, (await LOADERS[locale].common()).messages);
  const [, admin] = await Promise.all([loadMessages(locale), LOADERS[locale].admin()]);
  return addChunk(locale, part, admin.messages);
}

/**
 * The same promise for every caller, as React's `use` needs. A failed one stays too: a new promise on each
 * render would ask for the chunk without end. `forgetFailedLoad` lets a later choice try again.
 */
export function loadMessages(locale: AppLocale, part: MessagesPart = "common"): Promise<Messages> {
  const key: PartKey = `${part}:${locale}`;
  const cached = registry.pending.get(key);
  if (cached !== undefined) return cached;
  const load = fetchPart(locale, part);
  load.catch(() => registry.failed.add(key));
  registry.pending.set(key, load);
  return load;
}

export function forgetFailedLoad(): void {
  for (const key of registry.failed) registry.pending.delete(key);
  registry.failed.clear();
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
