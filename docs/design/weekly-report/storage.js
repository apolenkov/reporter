"use strict";

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function freshState() {
  return {
    version: 1,
    activeGroup: "platform",
    groups: clone(SEED_GROUPS),
    savedAt: new Date().toISOString(),
  };
}

function validPrev(item) {
  return item && typeof item.id === "string" && typeof item.text === "string";
}

function validCurrent(item) {
  return item && typeof item.id === "string" && typeof item.text === "string";
}

function normalizeGroup(stored, seed) {
  if (!stored || !Array.isArray(stored.previous) || !Array.isArray(stored.current)) {
    return clone(seed);
  }
  const previous = stored.previous.filter(validPrev).map(function (item) {
    return {
      id: item.id,
      text: item.text,
      project: typeof item.project === "string" ? item.project : seed.defaultProject,
      done: item.done === true,
      transferred: item.transferred === true,
    };
  });
  const current = stored.current.filter(validCurrent).map(function (item) {
    return {
      id: item.id,
      text: item.text,
      project: typeof item.project === "string" ? item.project : seed.defaultProject,
      carriedFrom: typeof item.carriedFrom === "string" ? item.carriedFrom : null,
    };
  });
  let draftEdit = null;
  if (
    stored.draftEdit &&
    typeof stored.draftEdit.itemId === "string" &&
    typeof stored.draftEdit.value === "string"
  ) {
    if (
      current.some(function (item) {
        return item.id === stored.draftEdit.itemId;
      })
    ) {
      draftEdit = {
        itemId: stored.draftEdit.itemId,
        value: stored.draftEdit.value,
      };
    }
  }
  const history = Array.isArray(stored.history)
    ? stored.history
        .filter(function (entry) {
          return (
            entry &&
            entry.snapshot &&
            Array.isArray(entry.snapshot.previous) &&
            Array.isArray(entry.snapshot.current)
          );
        })
        .slice(0, 30)
        .map(function (entry) {
          return {
            label: typeof entry.label === "string" ? entry.label : "действие",
            undo: typeof entry.undo === "string" ? entry.undo : "действие",
            snapshot: {
              previous: clone(entry.snapshot.previous.filter(validPrev)),
              current: clone(entry.snapshot.current.filter(validCurrent)),
            },
          };
        })
    : [];
  return {
    id: seed.id,
    name: seed.name,
    lead: seed.lead,
    defaultProject: seed.defaultProject,
    previous: previous,
    current: current,
    composerDraft: typeof stored.composerDraft === "string" ? stored.composerDraft : "",
    draftEdit: draftEdit,
    history: history,
  };
}

function loadState() {
  let raw;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch (err) {
    return null;
  }
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 1 || !parsed.groups) return null;
    const base = freshState();
    base.activeGroup = parsed.groups[parsed.activeGroup] ? parsed.activeGroup : "platform";
    Object.keys(SEED_GROUPS).forEach(function (key) {
      base.groups[key] = normalizeGroup(parsed.groups[key], SEED_GROUPS[key]);
    });
    if (parsed.savedAt && !Number.isNaN(Date.parse(parsed.savedAt))) base.savedAt = parsed.savedAt;
    return base;
  } catch {
    return null;
  }
}

let app = loadState();
let isFresh = false;
if (!app) {
  app = freshState();
  isFresh = true;
}

function writeStorage() {
  app.savedAt = new Date().toISOString();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(app));
}

function persist(options) {
  const quiet = options && options.quiet === true;
  try {
    writeStorage();
    saveUi.status = quiet ? "saved" : "saving";
    clearTimeout(saveUi.timer);
    if (!quiet) {
      saveUi.timer = setTimeout(function () {
        saveUi.status = "saved";
        renderSaveBadge();
      }, 280);
    }
    renderSaveBadge();
    return true;
  } catch {
    saveUi.status = "error";
    clearTimeout(saveUi.timer);
    renderSaveBadge();
    return false;
  }
}
