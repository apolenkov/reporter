// @vitest-environment node

import { describe, expect, it } from "vitest";

import { type Messages, messagesForLocale } from "../../../../i18n/messages";

type Locale = "ru" | "en";

interface SearchField {
  readonly placeholder: string;
  readonly aria: string;
}

const LOCALES = ["ru", "en"] as const satisfies readonly Locale[];

function addLabels(messages: Messages): readonly string[] {
  const { adminCore, adminOps, adminPeriod } = messages;
  return [
    adminCore.users.add,
    adminCore.groups.add,
    adminCore.products.add,
    adminCore.activities.add,
    adminPeriod.tab.newPeriod,
    adminOps.reminders.newButton,
  ];
}

function searchFields(messages: Messages): readonly SearchField[] {
  const { adminCore, adminOps, adminPeriod } = messages;
  return [
    { placeholder: adminCore.users.searchPlaceholder, aria: adminCore.users.searchAria },
    { placeholder: adminCore.groups.searchPlaceholder, aria: adminCore.groups.searchAria },
    { placeholder: adminCore.products.filterPlaceholder, aria: adminCore.products.filterAria },
    {
      placeholder: adminCore.activities.filterPlaceholder,
      aria: adminCore.activities.filterAria,
    },
    { placeholder: adminPeriod.tab.searchPlaceholder, aria: adminPeriod.tab.searchAria },
    { placeholder: adminOps.reminders.searchPlaceholder, aria: adminOps.reminders.searchAria },
    { placeholder: adminOps.jobs.searchPlaceholder, aria: adminOps.jobs.searchAria },
    { placeholder: adminOps.actionLog.searchPlaceholder, aria: adminOps.actionLog.searchAria },
  ];
}

function prefixes(locale: Locale): { readonly add: string; readonly search: string } {
  return locale === "ru"
    ? { add: "Добавить ", search: "Поиск " }
    : { add: "Add ", search: "Search " };
}

function editLabels(messages: Messages): readonly string[] {
  const { adminCore, adminOps, adminPeriod } = messages;
  return [
    adminCore.users.editAria,
    adminCore.groups.editAria,
    adminCore.products.editAria,
    adminCore.activities.editAria,
    adminPeriod.actions.editPeriod,
    adminOps.reminders.row.editAria,
  ];
}

describe("admin tab labels", () => {
  it.each(LOCALES)("names the edit, archive and restore actions alike in %s", (locale) => {
    const messages = messagesForLocale(locale);
    const { adminCore, adminPeriod } = messages;
    const { users, groups, products, activities } = adminCore;
    const [verb] = users.editAria.split(/[\s:]/u);
    for (const label of editLabels(messages)) {
      expect(label.split(/[\s:]/u)[0], label).toBe(verb);
    }
    expect(new Set([groups.archive, products.archive, activities.archive]).size).toBe(1);
    const restore = [groups.restoreAria, products.restoreAria, activities.restoreAria].map(
      (label) => label.replace(/:? \{name\}$/u, ""),
    );
    expect(new Set([...restore, adminPeriod.actions.unarchivePeriod]).size).toBe(1);
  });

  it.each(LOCALES)("names every add action alike in %s", (locale) => {
    const prefix = prefixes(locale).add;
    for (const label of addLabels(messagesForLocale(locale))) {
      expect(label.startsWith(prefix), label).toBe(true);
    }
  });

  it.each(LOCALES)("matches the add header with its dialog title in %s", (locale) => {
    const { adminCore } = messagesForLocale(locale);
    expect(adminCore.users.addTitle).toBe(adminCore.users.add);
    expect(adminCore.groups.addTitle).toBe(adminCore.groups.add);
    expect(adminCore.products.addTitle).toBe(adminCore.products.add);
    expect(adminCore.activities.addTitle).toBe(adminCore.activities.add);
  });

  it.each(LOCALES)("names every search field and its accessible name alike in %s", (locale) => {
    const prefix = prefixes(locale).search;
    for (const field of searchFields(messagesForLocale(locale))) {
      expect(field.placeholder.startsWith(prefix), field.placeholder).toBe(true);
      expect(field.placeholder.endsWith("…"), field.placeholder).toBe(true);
      expect(field.placeholder.slice(0, -1), field.aria).toBe(field.aria);
    }
  });
});
