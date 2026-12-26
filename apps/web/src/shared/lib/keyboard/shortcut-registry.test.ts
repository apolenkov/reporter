import { describe, expect, it } from "vitest";

import {
  ariaKeyshortcuts,
  formatShortcut,
  isEditableTarget,
  isMacNavigator,
  matchesShortcut,
  resolveKeyboardScreen,
  shortcutsForScreen,
} from "./shortcut-registry";

function params(query = ""): URLSearchParams {
  return new URLSearchParams(query);
}

describe("shortcut registry", () => {
  it("formats keys for macOS and other platforms", () => {
    expect(formatShortcut("quickJump", true)).toBe("⌘K");
    expect(formatShortcut("quickJump", false)).toBe("Ctrl+K");
    expect(formatShortcut("moveNext", true)).toBe("⌥→");
    expect(formatShortcut("movePrev", false)).toBe("Alt+←");
    expect(formatShortcut("saveRecord", true)).toBe("⌘Enter");
    expect(formatShortcut("saveRecord", false)).toBe("Ctrl+Enter");
    expect(formatShortcut("saveAndAdd", true)).toBe("⌘⇧Enter");
    expect(formatShortcut("saveAndAdd", false)).toBe("Ctrl+Shift+Enter");
  });

  it("builds aria-keyshortcuts values with both primary modifiers", () => {
    expect(ariaKeyshortcuts("quickJump")).toBe("Meta+K Control+K");
    expect(ariaKeyshortcuts("saveAndAdd")).toBe("Meta+Shift+Enter Control+Shift+Enter");
    expect(ariaKeyshortcuts("moveNext")).toBe("Alt+ArrowRight");
    expect(ariaKeyshortcuts("fullscreen")).toBe("F");
    expect(ariaKeyshortcuts("shortcutsHelp")).toBe("?");
  });

  it("matches the defined key strokes with modifiers", () => {
    expect(matchesShortcut({ key: "k", metaKey: true }, "quickJump")).toBe(true);
    expect(matchesShortcut({ key: "K", ctrlKey: true }, "quickJump")).toBe(true);
    expect(matchesShortcut({ key: "k", ctrlKey: true, shiftKey: true }, "quickJump")).toBe(false);
    expect(matchesShortcut({ key: "Enter", ctrlKey: true }, "saveRecord")).toBe(true);
    expect(matchesShortcut({ key: "Enter", metaKey: true, shiftKey: true }, "saveAndAdd")).toBe(
      true,
    );
    expect(matchesShortcut({ key: "Enter", metaKey: true }, "saveAndAdd")).toBe(false);
    expect(matchesShortcut({ key: "ArrowLeft", altKey: true }, "movePrev")).toBe(true);
    expect(matchesShortcut({ key: "ArrowLeft" }, "movePrev")).toBe(false);
    expect(matchesShortcut({ key: "?" }, "shortcutsHelp")).toBe(true);
    expect(matchesShortcut({ key: "f" }, "fullscreen")).toBe(true);
    expect(matchesShortcut({ key: "F", shiftKey: true }, "fullscreen")).toBe(false);
  });

  it("matches ? typed with Shift, as real keyboards send it", () => {
    expect(matchesShortcut({ key: "?", shiftKey: true }, "shortcutsHelp")).toBe(true);
    expect(matchesShortcut({ key: "/" }, "shortcutsHelp")).toBe(false);
    expect(matchesShortcut({ key: "?", shiftKey: true, ctrlKey: true }, "shortcutsHelp")).toBe(
      false,
    );
  });

  it("matches a letter by its physical key on a Cyrillic layout only", () => {
    expect(matchesShortcut({ key: "л", code: "KeyK", metaKey: true }, "quickJump")).toBe(true);
    expect(matchesShortcut({ key: "а", code: "KeyF" }, "fullscreen")).toBe(true);
    expect(matchesShortcut({ key: "t", code: "KeyK", ctrlKey: true }, "quickJump")).toBe(false);
  });

  it("lists only shortcuts active on the screen for the role", () => {
    const ids = (
      screen: Parameters<typeof shortcutsForScreen>[0],
      role: Parameters<typeof shortcutsForScreen>[1],
    ) => shortcutsForScreen(screen, role).map((definition) => definition.id);
    expect(ids("overview", "lead")).toEqual([
      "quickJump",
      "shortcutsHelp",
      "saveRecord",
      "saveAndAdd",
      "moveNext",
      "movePrev",
      "recordsUp",
      "recordsDown",
    ]);
    expect(ids("overview", "head")).toEqual(["quickJump", "shortcutsHelp", "saveRecord"]);
    expect(ids("slides", "lead")).toEqual([
      "quickJump",
      "shortcutsHelp",
      "slidesNext",
      "slidesPrev",
      "slidesFirst",
      "slidesLast",
      "fullscreen",
    ]);
    expect(ids("other", "viewer")).toEqual(["quickJump", "shortcutsHelp"]);
    expect(ids("overview", null)).toEqual([]);
  });

  it("resolves the screen from the route and mode", () => {
    expect(resolveKeyboardScreen("/reporter/report/abc", params())).toBe("overview");
    expect(resolveKeyboardScreen("/reporter/report/abc", params("mode=edit"))).toBe("report");
    expect(resolveKeyboardScreen("/reporter/report/abc", params("mode=slides"))).toBe("slides");
    expect(resolveKeyboardScreen("/head/report/abc", params())).toBe("report");
    expect(resolveKeyboardScreen("/reports/abc", params("mode=slides"))).toBe("slides");
    expect(resolveKeyboardScreen("/reports/trends", params())).toBe("other");
    expect(resolveKeyboardScreen("/reports", params())).toBe("other");
    expect(resolveKeyboardScreen("/head/dashboard", params())).toBe("other");
  });

  it("treats an opened report at /reports/<id> as a report screen", () => {
    expect(resolveKeyboardScreen("/reports/abc", params())).toBe("report");
  });

  it("recognises editable targets and macOS navigators", () => {
    const input = document.createElement("input");
    const textarea = document.createElement("textarea");
    const button = document.createElement("button");
    const editable = document.createElement("div");
    editable.setAttribute("contenteditable", "true");
    expect(isEditableTarget(input)).toBe(true);
    expect(isEditableTarget(textarea)).toBe(true);
    expect(isEditableTarget(button)).toBe(false);
    expect(isEditableTarget(editable)).toBe(true);
    expect(isMacNavigator({ platform: "MacIntel", userAgent: "Mozilla" })).toBe(true);
    expect(isMacNavigator({ platform: "Win32", userAgent: "Mozilla" })).toBe(false);
    expect(isMacNavigator(undefined)).toBe(false);
  });
});
