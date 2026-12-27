import type { Role } from "@weeklyreport/shared";

// Every keyboard combination the product ships is declared once here. The help
// dialog, the visible hints and aria-keyshortcuts all read this registry, so a
// new shortcut cannot exist only in a hidden event handler.
export type ShortcutId =
  | "quickJump"
  | "shortcutsHelp"
  | "saveRecord"
  | "saveAndAdd"
  | "moveNext"
  | "movePrev"
  | "recordsUp"
  | "recordsDown"
  | "slidesNext"
  | "slidesPrev"
  | "slidesFirst"
  | "slidesLast"
  | "fullscreen";

export type KeyboardScreen = "overview" | "report" | "slides" | "other";

type ShortcutLabelKey =
  | "shortcuts.items.quickJump"
  | "shortcuts.items.shortcutsHelp"
  | "shortcuts.items.saveRecord"
  | "shortcuts.items.saveAndAdd"
  | "shortcuts.items.moveNext"
  | "shortcuts.items.movePrev"
  | "shortcuts.items.recordsUp"
  | "shortcuts.items.recordsDown"
  | "shortcuts.items.slidesNext"
  | "shortcuts.items.slidesPrev"
  | "shortcuts.items.slidesFirst"
  | "shortcuts.items.slidesLast"
  | "shortcuts.items.fullscreen";

interface KeyStroke {
  readonly key: string;
  /** Cmd on macOS, Ctrl elsewhere; both are accepted on every platform. */
  readonly primary?: boolean;
  readonly alt?: boolean;
  readonly shift?: boolean;
}

export interface ShortcutDefinition {
  readonly id: ShortcutId;
  readonly labelKey: ShortcutLabelKey;
  readonly keys: KeyStroke;
  readonly screens: readonly KeyboardScreen[];
  readonly roles: readonly Role[];
}

const ALL_SCREENS: readonly KeyboardScreen[] = ["overview", "report", "slides", "other"];
const REPORT_SCREENS: readonly KeyboardScreen[] = ["overview", "report"];
const ALL_ROLES: readonly Role[] = ["lead", "head", "admin", "viewer"];
const WRITER_ROLES: readonly Role[] = ["lead", "head", "admin"];
const LEAD_ONLY: readonly Role[] = ["lead"];

const DEFINITIONS: readonly ShortcutDefinition[] = [
  {
    id: "quickJump",
    labelKey: "shortcuts.items.quickJump",
    keys: { key: "k", primary: true },
    screens: ALL_SCREENS,
    roles: ALL_ROLES,
  },
  {
    id: "shortcutsHelp",
    labelKey: "shortcuts.items.shortcutsHelp",
    keys: { key: "?" },
    screens: ALL_SCREENS,
    roles: ALL_ROLES,
  },
  {
    id: "saveRecord",
    labelKey: "shortcuts.items.saveRecord",
    keys: { key: "Enter", primary: true },
    screens: REPORT_SCREENS,
    roles: WRITER_ROLES,
  },
  {
    id: "saveAndAdd",
    labelKey: "shortcuts.items.saveAndAdd",
    keys: { key: "Enter", primary: true, shift: true },
    screens: REPORT_SCREENS,
    roles: LEAD_ONLY,
  },
  {
    id: "moveNext",
    labelKey: "shortcuts.items.moveNext",
    keys: { key: "ArrowRight", alt: true },
    screens: ["overview"],
    roles: LEAD_ONLY,
  },
  {
    id: "movePrev",
    labelKey: "shortcuts.items.movePrev",
    keys: { key: "ArrowLeft", alt: true },
    screens: ["overview"],
    roles: LEAD_ONLY,
  },
  {
    id: "recordsUp",
    labelKey: "shortcuts.items.recordsUp",
    keys: { key: "ArrowUp" },
    screens: ["overview"],
    roles: LEAD_ONLY,
  },
  {
    id: "recordsDown",
    labelKey: "shortcuts.items.recordsDown",
    keys: { key: "ArrowDown" },
    screens: ["overview"],
    roles: LEAD_ONLY,
  },
  {
    id: "slidesNext",
    labelKey: "shortcuts.items.slidesNext",
    keys: { key: "ArrowRight" },
    screens: ["slides"],
    roles: ALL_ROLES,
  },
  {
    id: "slidesPrev",
    labelKey: "shortcuts.items.slidesPrev",
    keys: { key: "ArrowLeft" },
    screens: ["slides"],
    roles: ALL_ROLES,
  },
  {
    id: "slidesFirst",
    labelKey: "shortcuts.items.slidesFirst",
    keys: { key: "Home" },
    screens: ["slides"],
    roles: ALL_ROLES,
  },
  {
    id: "slidesLast",
    labelKey: "shortcuts.items.slidesLast",
    keys: { key: "End" },
    screens: ["slides"],
    roles: ALL_ROLES,
  },
  {
    id: "fullscreen",
    labelKey: "shortcuts.items.fullscreen",
    keys: { key: "f" },
    screens: ["slides"],
    roles: ALL_ROLES,
  },
];

const BY_ID = new Map(DEFINITIONS.map((definition) => [definition.id, definition]));

function shortcutDefinition(id: ShortcutId): ShortcutDefinition {
  const definition = BY_ID.get(id);
  if (!definition) throw new Error(`Unknown shortcut: ${id}`);
  return definition;
}

export function shortcutsForScreen(
  screen: KeyboardScreen,
  role: Role | null,
): readonly ShortcutDefinition[] {
  if (role === null) return [];
  return DEFINITIONS.filter(
    (definition) => definition.screens.includes(screen) && definition.roles.includes(role),
  );
}

type NavigatorLike = Pick<Navigator, "platform" | "userAgent"> | undefined;

// A pure check so tests can exercise both platforms without touching globals.
export function isMacNavigator(navigatorLike: NavigatorLike): boolean {
  if (!navigatorLike) return false;
  return /mac|iphone|ipad|ipod/iu.test(`${navigatorLike.platform} ${navigatorLike.userAgent}`);
}

export function detectMac(): boolean {
  return typeof navigator === "undefined" ? false : isMacNavigator(navigator);
}

const KEY_LABELS: Readonly<Record<string, string>> = {
  ArrowRight: "→",
  ArrowLeft: "←",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Enter: "Enter",
  "?": "?",
};

function displayKey(key: string): string {
  if (key.length === 1) return key.toUpperCase();
  return KEY_LABELS[key] ?? key;
}

function modifierParts(stroke: KeyStroke, isMac: boolean): readonly string[] {
  const macGlyphs = ["⌘", "⌥", "⇧"] as const;
  const winLabels = ["Ctrl", "Alt", "Shift"] as const;
  const [primary, alt, shift] = isMac ? macGlyphs : winLabels;
  const parts: string[] = [];
  if (stroke.primary) parts.push(primary);
  if (stroke.alt) parts.push(alt);
  if (stroke.shift) parts.push(shift);
  return parts;
}

/** Human-readable label for a hint: `⌘K` / `⌥←` on macOS, `Ctrl+K` / `Alt+←` elsewhere. */
export function formatShortcut(id: ShortcutId, isMac: boolean): string {
  const { keys } = shortcutDefinition(id);
  const modifiers = modifierParts(keys, isMac).join(isMac ? "" : "+");
  const key = displayKey(keys.key);
  if (modifiers === "") return key;
  return isMac ? `${modifiers}${key}` : `${modifiers}+${key}`;
}

/** Value for the `aria-keyshortcuts` attribute; primary lists both Meta and Control. */
export function ariaKeyshortcuts(id: ShortcutId): string {
  const { keys } = shortcutDefinition(id);
  const suffixes: string[] = [];
  if (keys.alt) suffixes.push("Alt");
  if (keys.shift) suffixes.push("Shift");
  const keyName = keys.key.length === 1 ? keys.key.toUpperCase() : keys.key;
  const withModifiers = (modifiers: readonly string[]) => [...modifiers, keyName].join("+");
  if (keys.primary) {
    return `${withModifiers(["Meta", ...suffixes])} ${withModifiers(["Control", ...suffixes])}`;
  }
  return withModifiers(suffixes);
}

interface KeyEventLike {
  readonly key: string;
  readonly code?: string | undefined;
  readonly ctrlKey?: boolean | undefined;
  readonly metaKey?: boolean | undefined;
  readonly altKey?: boolean | undefined;
  readonly shiftKey?: boolean | undefined;
  readonly isComposing?: boolean | undefined;
}

const LATIN_LETTER = /^[a-z]$/iu;

// A Cyrillic layout reports its own letter for the K key, so a Latin letter falls back to the
// physical key; a Latin layout such as Dvorak keeps its own letter.
function sameKey(event: KeyEventLike, definitionKey: string): boolean {
  if (event.key.toLowerCase() === definitionKey.toLowerCase()) return true;
  if (!LATIN_LETTER.test(definitionKey) || LATIN_LETTER.test(event.key)) return false;
  return event.code === `Key${definitionKey.toUpperCase()}`;
}

// "?" needs Shift on most layouts, so for a character that is not a letter the
// typed character decides and Shift is not compared.
function sameShift(event: KeyEventLike, keys: KeyStroke): boolean {
  if (keys.key.length === 1 && !LATIN_LETTER.test(keys.key)) return true;
  return (event.shiftKey === true) === (keys.shift === true);
}

export function matchesShortcut(event: KeyEventLike, id: ShortcutId): boolean {
  if (event.isComposing === true) return false;
  const { keys } = shortcutDefinition(id);
  const primaryPressed = event.metaKey === true || event.ctrlKey === true;
  if (primaryPressed !== (keys.primary === true)) return false;
  if ((event.altKey === true) !== (keys.alt === true)) return false;
  return sameShift(event, keys) && sameKey(event, keys.key);
}

/** True for text fields and editable hosts where printable keys belong to typing. */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.matches("input, textarea, select")) return true;
  const editable = target.closest("[contenteditable]");
  return editable !== null && editable.getAttribute("contenteditable") !== "false";
}

/** True when the path is the given path itself or something under it. */
function isOnOrUnder(pathname: string, path: string): boolean {
  return pathname === path || pathname.startsWith(`${path}/`);
}

/** One of the three report screens the page's path names, or null for anything else. */
function reportScreenOf(pathname: string): "lead" | "head" | "viewer" | null {
  if (isOnOrUnder(pathname, "/reporter/report")) return "lead";
  if (isOnOrUnder(pathname, "/head/report")) return "head";
  // The trends page lives under /reports/ but is not a report itself.
  if (pathname.startsWith("/reports/") && !pathname.startsWith("/reports/trends")) return "viewer";
  return null;
}

export function resolveKeyboardScreen(
  pathname: string,
  searchParams: Pick<URLSearchParams, "get">,
): KeyboardScreen {
  const report = reportScreenOf(pathname);
  if (report === null) return "other";
  const mode = searchParams.get("mode");
  if (mode === "slides") return "slides";
  if (report === "lead" && mode !== "edit") return "overview";
  return "report";
}
