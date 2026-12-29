import { beforeEach, describe, expect, it } from "vitest";

import { clearEntryDraft, type EntryDraft, readEntryDraft, saveEntryDraft } from "./entry-reload";

const T0 = 1_767_000_000_000;
const TTL = 30 * 60 * 1000;
const UNIT_ID = crypto.randomUUID();
const STABLE_ID = crypto.randomUUID();

const scope = {
  userId: crypto.randomUUID(),
  reportId: crypto.randomUUID(),
  sectionId: crypto.randomUUID(),
};

const noteDraft: EntryDraft = {
  kind: "item",
  week: "next",
  stableId: null,
  unitKind: "product",
  unitId: UNIT_ID,
  text: "Shipped the export",
  nextStepText: "Watch the error rate",
  status: "done",
  pausedReason: "",
  stageNames: ["Delivery"],
};
const riskEdit: EntryDraft = {
  kind: "risk",
  stableId: STABLE_ID,
  unitKind: "activity",
  unitId: UNIT_ID,
  text: "Vendor slips",
  impact: "A week late",
  mitigation: null,
  severity: "blocked",
  stageNames: [],
};
const decisionDraft: EntryDraft = {
  kind: "decision",
  stableId: null,
  unitKind: "product",
  unitId: UNIT_ID,
  text: "Drop the legacy exporter",
  impact: null,
  deadline: "2026-12-31",
  stageNames: ["Delivery"],
};

function onlyKey(): string {
  expect(window.sessionStorage).toHaveLength(1);
  const key = window.sessionStorage.key(0);
  if (key === null) throw new Error("no stored key");
  return key;
}

// Privacy mode and quota denial must never reach the form.
function withDeniedStorage(
  denial: Partial<Record<"getItem" | "setItem" | "removeItem", true>>,
  run: () => void,
): void {
  const original = window.sessionStorage;
  const thrower = () => {
    throw new Error("storage denied");
  };
  Object.defineProperty(window, "sessionStorage", {
    configurable: true,
    value: {
      get length() {
        return original.length;
      },
      key: (index: number) => original.key(index),
      getItem: (key: string) => (denial.getItem ? thrower() : original.getItem(key)),
      setItem: (key: string, value: string) => {
        if (denial.setItem) thrower();
        else original.setItem(key, value);
      },
      removeItem: (key: string) => {
        if (denial.removeItem) thrower();
        else original.removeItem(key);
      },
      clear: () => {
        original.clear();
      },
    },
  });
  try {
    run();
  } finally {
    Object.defineProperty(window, "sessionStorage", { configurable: true, value: original });
  }
}

beforeEach(() => {
  window.sessionStorage.clear();
});

describe("entry draft storage", () => {
  it("round-trips create and edit input for every kind", () => {
    for (const draft of [
      noteDraft,
      { ...noteDraft, stableId: STABLE_ID },
      riskEdit,
      decisionDraft,
    ]) {
      expect(saveEntryDraft(scope, draft)).toBe(true);
      expect(readEntryDraft(scope)).toEqual(draft);
      clearEntryDraft(scope);
    }
  });

  it("keeps every user, report and section in its own key", () => {
    saveEntryDraft(scope, noteDraft);
    saveEntryDraft({ ...scope, sectionId: crypto.randomUUID() }, riskEdit);
    expect(window.sessionStorage).toHaveLength(2);
    expect(readEntryDraft(scope)).toEqual(noteDraft);
    expect(readEntryDraft({ ...scope, userId: crypto.randomUUID() })).toBeNull();
    expect(readEntryDraft({ ...scope, reportId: crypto.randomUUID() })).toBeNull();
    expect(readEntryDraft({ ...scope, sectionId: crypto.randomUUID() })).toBeNull();
  });

  it("keeps the weekly note separate from its sibling and the main entry", () => {
    const one = { ...scope, noteId: crypto.randomUUID() };
    const two = { ...scope, noteId: crypto.randomUUID() };
    const weekly = { kind: "note", title: "Title", description: "Description" } as const;
    saveEntryDraft(scope, noteDraft);
    saveEntryDraft(one, weekly);
    expect(readEntryDraft(two)).toBeNull();
    expect(readEntryDraft(one)).toEqual(weekly);
    expect(readEntryDraft(scope)).toEqual(noteDraft);
  });

  it("keeps one key per scope across rewrites", () => {
    saveEntryDraft(scope, noteDraft);
    saveEntryDraft(scope, { ...noteDraft, text: "Reworded" });
    expect(window.sessionStorage).toHaveLength(1);
    expect(readEntryDraft(scope)).toEqual({ ...noteDraft, text: "Reworded" });
  });

  it("reads without consuming, so waiting input survives repeated reads", () => {
    saveEntryDraft(scope, noteDraft);
    expect(readEntryDraft(scope)).not.toBeNull();
    expect(readEntryDraft(scope)).toEqual(noteDraft);
  });

  it("refuses an incomplete scope without touching storage", () => {
    expect(saveEntryDraft({ ...scope, userId: "" }, noteDraft)).toBe(false);
    expect(readEntryDraft({ ...scope, reportId: "" })).toBeNull();
    expect(() => {
      clearEntryDraft({ ...scope, sectionId: "" });
    }).not.toThrow();
    expect(window.sessionStorage).toHaveLength(0);
  });

  it("refuses to store service fields", () => {
    const polluted = { ...riskEdit, token: "receipt-1" } as EntryDraft;
    expect(saveEntryDraft(scope, polluted)).toBe(false);
    expect(window.sessionStorage).toHaveLength(0);
  });

  it("keeps a draft for its 30-minute TTL and drops it after", () => {
    saveEntryDraft(scope, noteDraft, T0);
    expect(readEntryDraft(scope, T0 + TTL)).toEqual(noteDraft);
    expect(readEntryDraft(scope, T0 + TTL + 1)).toBeNull();
    expect(window.sessionStorage).toHaveLength(0);
  });

  it("refuses a draft saved at a future time and drops the key", () => {
    saveEntryDraft(scope, noteDraft, T0);
    expect(readEntryDraft(scope, T0 - 1)).toBeNull();
    expect(window.sessionStorage).toHaveLength(0);
  });

  it("drops stored garbage and clears the key", () => {
    const envelope = (entry: unknown) => JSON.stringify({ version: 1, savedAt: T0, entry });
    const junk = [
      "not json",
      "null",
      JSON.stringify({ version: 2, savedAt: T0, entry: noteDraft }),
      envelope({ ...noteDraft, token: "secret" }),
      envelope({ ...riskEdit, text: undefined }),
      envelope({ ...noteDraft, status: "shipped" }),
      envelope({ ...riskEdit, severity: "urgent" }),
      envelope({ ...decisionDraft, stableId: "row-1" }),
      envelope({ ...noteDraft, week: "last" }),
      JSON.stringify({ version: 1, savedAt: 1.5, entry: noteDraft }),
    ];
    for (const stored of junk) {
      saveEntryDraft(scope, noteDraft);
      const key = onlyKey();
      expect(key).toContain(scope.sectionId);
      window.sessionStorage.setItem(key, stored);
      expect(readEntryDraft(scope, T0 + 1)).toBeNull();
      expect(window.sessionStorage).toHaveLength(0);
    }
  });

  it("survives a denied storage without throwing or losing the draft", () => {
    expect(saveEntryDraft(scope, noteDraft)).toBe(true);
    withDeniedStorage({ getItem: true, setItem: true, removeItem: true }, () => {
      expect(readEntryDraft(scope)).toBeNull();
      expect(saveEntryDraft(scope, riskEdit)).toBe(false);
      expect(() => {
        clearEntryDraft(scope);
      }).not.toThrow();
    });
    // The denial left the stored draft untouched: input typed while a save
    // was still waiting is readable once storage answers again.
    expect(readEntryDraft(scope)).toEqual(noteDraft);
  });

  it("clears only its own scope's draft", () => {
    const other = { ...scope, sectionId: crypto.randomUUID() };
    saveEntryDraft(scope, noteDraft);
    saveEntryDraft(other, riskEdit);
    clearEntryDraft(scope);
    expect(readEntryDraft(scope)).toBeNull();
    expect(readEntryDraft(other)).toEqual(riskEdit);
    clearEntryDraft(other);
    expect(window.sessionStorage).toHaveLength(0);
  });
});
