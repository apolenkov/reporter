"use strict";

function pushHistory(label, undo) {
  const group = getGroup();
  group.history.unshift({
    label: label,
    undo: undo,
    snapshot: {
      previous: clone(group.previous),
      current: clone(group.current),
    },
  });
  if (group.history.length > 30) group.history.length = 30;
}

function newId() {
  const randomValues = new Uint32Array(1);
  crypto.getRandomValues(randomValues);
  const suffix = randomValues[0].toString(36).padStart(7, "0").slice(0, 6);
  return "c-" + Date.now().toString(36) + "-" + suffix;
}

function syncInputFromGroup() {
  const group = getGroup();
  const input = document.getElementById(QUICK_INPUT_ID);
  input.value = group.composerDraft || "";
  if (
    group.draftEdit &&
    group.current.some(function (item) {
      return item.id === group.draftEdit.itemId;
    })
  ) {
    ui.editingId = group.draftEdit.itemId;
    ui.editingValue = group.draftEdit.value;
  } else {
    if (group.draftEdit) group.draftEdit = null;
    ui.editingId = null;
    ui.editingValue = "";
  }
  ui.editingError = null;
  ui.confirmTransfer = false;
  setComposerStatus("", "");
}

function pasteStatusMessage(linesCount, rawCount, emptyCount) {
  let message =
    "Вставлено строк: " +
    rawCount +
    " → добавлено " +
    linesCount +
    " " +
    itemWord(linesCount) +
    ".";
  if (emptyCount > 0) message += " Пустых строк пропущено: " + emptyCount + ".";
  return message;
}

function itemsStatusMessage(linesCount) {
  const prefix = linesCount > 1 ? "Добавлено из строк: " : "Добавлено: ";
  return prefix + linesCount + " " + itemWord(linesCount) + ". Поле готово к следующему вводу.";
}

function addItems(lines, meta) {
  const group = getGroup();
  if (!lines.length) return;
  const isPaste = Boolean(meta && meta.kind === "paste");
  pushHistory(isPaste ? "вставка строк" : "добавление", isPaste ? "вставку строк" : "добавление");
  const created = lines.map(function (text) {
    return {
      id: newId(),
      text: text,
      project: group.defaultProject,
      carriedFrom: null,
    };
  });
  group.current = created.concat(group.current);
  group.composerDraft = "";
  const input = document.getElementById(QUICK_INPUT_ID);
  input.value = "";
  if (isPaste) {
    setComposerStatus(
      pasteStatusMessage(lines.length, meta.rawCount, meta.emptyCount),
      meta.emptyCount > 0 ? "warn" : "",
    );
  } else {
    setComposerStatus(itemsStatusMessage(lines.length), "");
  }
  persist();
  renderAll();
}

function splitLines(text) {
  const raw = text.split(/\r\n|\r|\n/);
  const lines = [];
  let emptyCount = 0;
  raw.forEach(function (line) {
    const trimmed = line.trim();
    if (trimmed) lines.push(trimmed);
    else emptyCount += 1;
  });
  return { lines: lines, rawCount: raw.length, emptyCount: emptyCount };
}

function addFromInput() {
  const input = document.getElementById(QUICK_INPUT_ID);
  const value = input.value;
  if (!value.trim()) {
    setComposerStatus("Введите текст пункта — Enter добавит его в неделю.", "warn");
    input.focus();
    return;
  }
  if (/[\r\n]/.test(value)) {
    const parts = splitLines(value);
    addItems(parts.lines, {
      kind: "paste",
      rawCount: parts.rawCount,
      emptyCount: parts.emptyCount,
    });
  } else {
    addItems([value.trim()], { kind: "single" });
  }
  input.focus();
}

function startEdit(id) {
  const group = getGroup();
  const item = group.current.find(function (entry) {
    return entry.id === id;
  });
  if (!item) return;
  if (ui.editingId && ui.editingId !== id) {
    if (isEditingDirty()) {
      showToast("Сначала сохраните или отмените текущую правку.");
      const textarea = document.getElementById("edit-textarea");
      if (textarea) textarea.focus();
      return;
    }
  }
  const same = group.current.find(function (entry) {
    return entry.id === ui.editingId;
  });
  if (same && ui.editingId !== id) {
    ui.editingId = null;
    ui.editingValue = "";
    group.draftEdit = null;
  }
  ui.editingId = id;
  ui.editingValue = item.text;
  ui.editingError = null;
  ui.focusEditor = true;
  group.draftEdit = null;
  renderAll();
}

function saveEdit() {
  const group = getGroup();
  const item = group.current.find(function (entry) {
    return entry.id === ui.editingId;
  });
  if (!item) {
    ui.editingId = null;
    ui.editingValue = "";
    group.draftEdit = null;
    renderAll();
    return;
  }
  const trimmed = ui.editingValue.trim();
  if (!trimmed) {
    ui.editingError = "Текст пункта не может быть пустым.";
    ui.focusEditor = true;
    renderAll();
    return;
  }
  const id = item.id;
  if (trimmed === item.text) {
    ui.editingId = null;
    ui.editingValue = "";
    ui.editingError = null;
    group.draftEdit = null;
    persist({ quiet: true });
    renderAll();
    focusEditButton(id);
    return;
  }
  pushHistory("исправление", "исправление");
  item.text = trimmed;
  ui.editingId = null;
  ui.editingValue = "";
  ui.editingError = null;
  ui.focusEditor = false;
  group.draftEdit = null;
  persist();
  renderAll();
  focusEditButton(id);
  showToast("Пункт исправлен на месте.", { undo: true });
}

function cancelEdit() {
  const group = getGroup();
  const id = ui.editingId;
  ui.editingId = null;
  ui.editingValue = "";
  ui.editingError = null;
  ui.focusEditor = false;
  group.draftEdit = null;
  persist({ quiet: true });
  renderAll();
  if (id) focusEditButton(id);
}

function focusEditButton(id) {
  const list = document.getElementById("current-list");
  const button = list.querySelector('[data-action="edit"][data-id="' + cssEscape(id) + '"]');
  if (!button) return;
  button.scrollIntoView({ block: "nearest" });
  button.focus();
}

function deleteItem(id) {
  const group = getGroup();
  const item = group.current.find(function (entry) {
    return entry.id === id;
  });
  if (!item) return;
  pushHistory("удаление", "удаление");
  group.current = group.current.filter(function (entry) {
    return entry.id !== id;
  });
  if (ui.editingId === id) {
    ui.editingId = null;
    ui.editingValue = "";
    ui.editingError = null;
  }
  if (group.draftEdit && group.draftEdit.itemId === id) group.draftEdit = null;
  persist();
  renderAll();
  showToast("Пункт удалён.", { undo: true });
  const undoBtn = document.getElementById("undo-btn");
  if (!undoBtn.disabled) undoBtn.focus();
}

function undo() {
  const group = getGroup();
  const entry = group.history.shift();
  if (!entry) return;
  group.previous = clone(entry.snapshot.previous);
  group.current = clone(entry.snapshot.current);
  if (
    ui.editingId &&
    !group.current.some(function (item) {
      return item.id === ui.editingId;
    })
  ) {
    ui.editingId = null;
    ui.editingValue = "";
    ui.editingError = null;
  }
  if (
    group.draftEdit &&
    !group.current.some(function (item) {
      return item.id === group.draftEdit.itemId;
    })
  ) {
    group.draftEdit = null;
  }
  ui.confirmTransfer = false;
  cleanSelection();
  persist();
  renderAll();
  hideToast();
  showToast("Последнее действие отменено: " + entry.label + ".", {
    undo: false,
  });
  const undoBtn = document.getElementById("undo-btn");
  if (!undoBtn.disabled) {
    undoBtn.focus();
  } else {
    const input = document.getElementById(QUICK_INPUT_ID);
    if (input && !ui.editingId) input.focus();
  }
}

function askTransfer() {
  if (selectedEligibleIds().length === 0) return;
  ui.confirmTransfer = true;
  ui.focusConfirm = true;
  renderPrevious();
}

function cancelTransfer() {
  ui.confirmTransfer = false;
  renderPrevious();
  const btn = document.querySelector('#transfer-toolbar [data-action="ask-transfer"]');
  if (btn) btn.focus();
}

function confirmTransfer() {
  const group = getGroup();
  const selected = new Set(selectedEligibleIds());
  if (selected.size === 0) {
    ui.confirmTransfer = false;
    renderAll();
    showToast("Дубль не создан: выбранные пункты уже перенесены.");
    return;
  }
  const existingSources = new Set(
    group.current
      .map(function (item) {
        return item.carriedFrom;
      })
      .filter(Boolean),
  );
  const toTransfer = group.previous.filter(function (item) {
    return (
      selected.has(item.id) && !item.done && !item.transferred && !existingSources.has(item.id)
    );
  });
  if (toTransfer.length === 0) {
    ui.confirmTransfer = false;
    renderAll();
    showToast("Дубль не создан: эти пункты уже перенесены в «Эту неделю».");
    return;
  }
  pushHistory("перенос", "перенос");
  const created = toTransfer.map(function (item) {
    item.transferred = true;
    return {
      id: newId(),
      text: item.text,
      project: item.project,
      carriedFrom: item.id,
    };
  });
  group.current = created.concat(group.current);
  const selection = getSelection();
  toTransfer.forEach(function (item) {
    selection.delete(item.id);
  });
  ui.confirmTransfer = false;
  ui.mobileWeek = "current";
  ui.focusCurrentId = created[0].id;
  persist();
  renderAll();
  const count = created.length;
  const message =
    count === 1
      ? "Перенесён 1 пункт в «Эту неделю». Прошлый отчёт не изменился."
      : "Перенесено " +
        count +
        " " +
        itemWord(count) +
        " в «Эту неделю». Прошлый отчёт не изменился.";
  showToast(message, { undo: true });
}

function selectAll() {
  const selection = getSelection();
  eligiblePreviousIds().forEach(function (id) {
    selection.add(id);
  });
  ui.confirmTransfer = false;
  renderPrevious();
  const btn = document.querySelector('#transfer-toolbar [data-action="ask-transfer"]');
  if (btn) btn.focus();
}

function clearSelection() {
  getSelection().clear();
  ui.confirmTransfer = false;
  renderPrevious();
  const first = document.querySelector("#prev-list input[data-prev-id]");
  if (first) first.focus();
}

function setMobileWeek(week, focus) {
  ui.mobileWeek = week;
  renderTabs();
  if (focus) {
    const tab = document.getElementById(week === "previous" ? "tab-previous" : "tab-current");
    if (tab) tab.focus();
  }
}
