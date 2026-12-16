"use strict";

const SUCCESS_PILL_CLASS = "pill pill-success";
const ITEM_META_OPEN = '<div class="item-meta">';

function esc(value) {
  return String(value).replace(/[&<>"']/g, function (chr) {
    return {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[chr];
  });
}

function plural(count, one, few, many) {
  const n10 = count % 10;
  const n100 = count % 100;
  if (n10 === 1 && n100 !== 11) return one;
  if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) return few;
  return many;
}

function itemWord(count) {
  return plural(count, "пункт", "пункта", "пунктов");
}
function lineWord(count) {
  return plural(count, "строку", "строки", "строк");
}

function formatTime(iso) {
  try {
    return new Intl.DateTimeFormat("ru-RU", {
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch (err) {
    return "";
  }
}

function shortText(text) {
  const flat = String(text).replace(/\s+/g, " ").trim();
  return flat.length > 60 ? flat.slice(0, 57) + "…" : flat;
}

function getGroup() {
  return app.groups[app.activeGroup];
}

function getSelection() {
  if (!ui.selection[app.activeGroup]) ui.selection[app.activeGroup] = new Set();
  return ui.selection[app.activeGroup];
}

function eligiblePreviousIds() {
  const group = getGroup();
  return group.previous
    .filter(function (item) {
      return !item.done && !item.transferred;
    })
    .map(function (item) {
      return item.id;
    });
}

function selectedEligibleIds() {
  const eligible = new Set(eligiblePreviousIds());
  return Array.from(getSelection()).filter(function (id) {
    return eligible.has(id);
  });
}

function cleanSelection() {
  const selection = getSelection();
  const eligible = new Set(eligiblePreviousIds());
  Array.from(selection).forEach(function (id) {
    if (!eligible.has(id)) selection.delete(id);
  });
  return selection;
}

function isEditingDirty() {
  if (!ui.editingId) return false;
  const item = getGroup().current.find(function (entry) {
    return entry.id === ui.editingId;
  });
  return !!item && ui.editingValue !== item.text;
}

function renderSaveBadge() {
  const badge = document.getElementById("save-badge");
  if (saveUi.status === "saving") {
    badge.className = "save-badge is-saving";
    badge.innerHTML =
      '<span class="save-spinner" aria-hidden="true"></span><span>Сохранение…</span>';
    return;
  }
  if (saveUi.status === "error") {
    badge.className = "save-badge is-error";
    badge.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 9v4M12 17h.01"/><path d="M10.3 3.8 2.5 17a2 2 0 0 0 1.7 3h15.6a2 2 0 0 0 1.7-3L13.7 3.8a2 2 0 0 0-3.4 0Z"/></svg><span>Не сохранено — локальное хранилище недоступно</span>';
    return;
  }
  badge.className = "save-badge is-saved";
  badge.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg><span>Сохранено локально · ' +
    esc(formatTime(app.savedAt)) +
    "</span>";
}

function renderUndo() {
  const button = document.getElementById("undo-btn");
  const label = document.getElementById("undo-label");
  const group = getGroup();
  const last = group.history[0];
  if (!last) {
    button.disabled = true;
    label.textContent = "Отменить";
    button.title = "Нет действий для отмены";
    button.setAttribute("aria-label", "Отменить последнее действие");
    return;
  }
  button.disabled = false;
  label.textContent = "Отменить " + last.undo;
  button.title = "Отменить последнее действие: " + last.label;
  button.setAttribute("aria-label", "Отменить последнее действие: " + last.label);
}

function renderTabs() {
  const board = document.getElementById("board");
  board.dataset.activeWeek = ui.mobileWeek;
  const tabPrev = document.getElementById("tab-previous");
  const tabCur = document.getElementById("tab-current");
  const isPrev = ui.mobileWeek === "previous";
  tabPrev.setAttribute("aria-selected", String(isPrev));
  tabPrev.tabIndex = isPrev ? 0 : -1;
  tabCur.setAttribute("aria-selected", String(!isPrev));
  tabCur.tabIndex = isPrev ? -1 : 0;

  const group = getGroup();
  const openPrev = group.previous.filter(function (item) {
    return !item.done && !item.transferred;
  }).length;
  const prevCount = document.getElementById("tab-prev-count");
  const curCount = document.getElementById("tab-cur-count");
  prevCount.textContent = openPrev > 0 ? String(openPrev) : "";
  prevCount.hidden = openPrev === 0;
  curCount.textContent = String(group.current.length);
}

function updatePreviousCount(countPill, eligibleCount, unfinishedCount) {
  if (eligibleCount > 0) {
    countPill.className = "pill pill-neutral";
    countPill.textContent = "К переносу: " + eligibleCount;
    return;
  }
  countPill.className = SUCCESS_PILL_CLASS;
  countPill.textContent = unfinishedCount > 0 ? "Всё перенесено" : "Всё закрыто";
}

function buildTransferToolbar(eligibleCount, selectedCount, unfinishedCount) {
  if (eligibleCount === 0) {
    return unfinishedCount === 0
      ? '<p class="toolbar-hint" style="margin:0">Незаконченных пунктов нет — прошлая неделя закрыта полностью.</p>'
      : '<p class="toolbar-hint" style="margin:0">Незаконченных пунктов для переноса нет — все они уже перенесены.</p>';
  }
  if (selectedCount === 0) {
    return (
      '<span class="toolbar-hint">Отметьте незаконченные пункты, чтобы перенести их.</span>' +
      '<button type="button" class="link-btn" data-action="select-all">Выбрать все (' +
      eligibleCount +
      ")</button>"
    );
  }
  return (
    '<span class="toolbar-count">Выбрано: <strong>' +
    selectedCount +
    "</strong></span>" +
    '<button type="button" class="btn btn-primary btn-small" data-action="ask-transfer">Перенести выбранные' +
    (selectedCount > 1 ? " (" + selectedCount + ")" : "") +
    "</button>" +
    '<button type="button" class="link-btn" data-action="clear-selection">Снять выбор</button>'
  );
}

function buildTransferConfirm(selectedCount) {
  const text = selectedCount === 1 ? "1 пункт" : selectedCount + " " + itemWord(selectedCount);
  return (
    '<div class="transfer-confirm" role="group" aria-labelledby="transfer-confirm-text">' +
    '<p id="transfer-confirm-text">Перенести ' +
    esc(text) +
    " в «Эту неделю»? Прошлый отчёт не изменится — пункты останутся там с пометкой «Перенесено».</p>" +
    '<div class="confirm-actions">' +
    '<button type="button" class="btn btn-primary btn-small" data-action="confirm-transfer">Перенести</button>' +
    '<button type="button" class="btn btn-secondary btn-small" data-action="cancel-transfer">Отмена</button>' +
    "</div>" +
    "</div>"
  );
}

function renderPreviousItem(item, selection) {
  const projectTag = item.project ? '<span class="tag">' + esc(item.project) + "</span>" : "";
  if (item.done) {
    return (
      '<li class="prev-item is-done" data-id="' +
      esc(item.id) +
      '">' +
      '<div class="row-static">' +
      '<span class="row-icon done" aria-hidden="true">✓</span>' +
      '<div class="row-body"><span class="item-text">' +
      esc(item.text) +
      "</span>" +
      ITEM_META_OPEN +
      projectTag +
      '<span class="pill pill-success">Готово</span></div></div>' +
      "</div></li>"
    );
  }
  if (item.transferred) {
    return (
      '<li class="prev-item is-carried" data-id="' +
      esc(item.id) +
      '">' +
      '<div class="row-static">' +
      '<span class="row-icon carried" aria-hidden="true">↪</span>' +
      '<div class="row-body"><span class="item-text">' +
      esc(item.text) +
      "</span>" +
      ITEM_META_OPEN +
      projectTag +
      '<span class="pill pill-carried">Перенесено</span></div></div>' +
      "</div></li>"
    );
  }
  const checked = selection.has(item.id);
  return (
    '<li class="prev-item" data-id="' +
    esc(item.id) +
    '">' +
    '<label class="row-check">' +
    '<input type="checkbox" class="checkbox" data-prev-id="' +
    esc(item.id) +
    '"' +
    (checked ? " checked" : "") +
    ' aria-label="Выбрать для переноса: ' +
    esc(item.text) +
    '">' +
    '<span class="check-visual" aria-hidden="true"></span>' +
    '<span class="row-body">' +
    '<span class="item-text">' +
    esc(item.text) +
    "</span>" +
    '<span class="item-meta">' +
    projectTag +
    '<span class="pill pill-open">Не закончено</span></span>' +
    "</span>" +
    "</label></li>"
  );
}

function restorePreviousFocus(list, confirm) {
  if (ui.restorePrevFocusId) {
    const id = ui.restorePrevFocusId;
    ui.restorePrevFocusId = null;
    const input = list.querySelector('input[data-prev-id="' + cssEscape(id) + '"]');
    if (input) input.focus();
  }
  if (ui.focusConfirm) {
    ui.focusConfirm = false;
    const button = confirm.querySelector('[data-action="confirm-transfer"]');
    if (button) button.focus();
  }
}

function renderPrevious() {
  const group = getGroup();
  const selection = cleanSelection();
  const unfinished = group.previous.filter(function (item) {
    return !item.done;
  });
  const eligible = eligiblePreviousIds();
  const selected = selectedEligibleIds();

  if (ui.confirmTransfer && selected.length === 0) ui.confirmTransfer = false;

  updatePreviousCount(
    document.getElementById("previous-count"),
    eligible.length,
    unfinished.length,
  );
  document.getElementById("transfer-toolbar").innerHTML = buildTransferToolbar(
    eligible.length,
    selected.length,
    unfinished.length,
  );

  const confirm = document.getElementById("transfer-confirm");
  confirm.innerHTML =
    ui.confirmTransfer && selected.length > 0 ? buildTransferConfirm(selected.length) : "";

  const list = document.getElementById("prev-list");
  if (group.previous.length === 0) {
    list.innerHTML = '<li class="empty-inline">На прошлой неделе не было пунктов.</li>';
  } else {
    list.innerHTML = group.previous
      .map(function (item) {
        return renderPreviousItem(item, selection);
      })
      .join("");
  }

  restorePreviousFocus(list, confirm);
}

function updateCurrentCount(countPill, count) {
  countPill.textContent = count === 0 ? "Пока пусто" : count + " " + itemWord(count);
  countPill.className = count === 0 ? "pill pill-neutral" : SUCCESS_PILL_CLASS;
}

function renderEditingCurrentItem(item) {
  return (
    '<li class="current-item is-editing" data-id="' +
    esc(item.id) +
    '">' +
    '<label class="sr-only" for="edit-textarea">Исправить пункт</label>' +
    '<textarea id="edit-textarea" class="edit-textarea" rows="2" aria-describedby="edit-hint edit-dirty"></textarea>' +
    '<p class="editor-error" id="edit-error" role="alert"' +
    (ui.editingError ? "" : " hidden") +
    ">" +
    esc(ui.editingError || "") +
    "</p>" +
    '<div class="editor-bar">' +
    '<span class="unsaved-note" id="edit-dirty"' +
    (ui.editingValue !== item.text ? "" : " hidden") +
    ">Есть несохранённые изменения</span>" +
    '<div class="editor-actions">' +
    '<button type="button" class="btn btn-primary btn-small" data-action="save-edit">Сохранить</button>' +
    '<button type="button" class="btn btn-secondary btn-small" data-action="cancel-edit">Отмена</button>' +
    "</div>" +
    "</div>" +
    '<p class="editor-hint" id="edit-hint"><kbd>Enter</kbd> — сохранить · <kbd>Shift</kbd>+<kbd>Enter</kbd> — новая строка · <kbd>Esc</kbd> — отмена</p>' +
    "</li>"
  );
}

function renderCurrentItem(item) {
  const carried = Boolean(item.carriedFrom);
  const projectTag = item.project ? '<span class="tag">' + esc(item.project) + "</span>" : "";
  const carriedTag = carried ? '<span class="pill pill-carried">Перенесено · 7–13 дек</span>' : "";
  return (
    '<li class="current-item' +
    (carried ? " is-carried" : "") +
    '" data-id="' +
    esc(item.id) +
    '">' +
    '<div class="row-body">' +
    '<span class="item-text">' +
    esc(item.text) +
    "</span>" +
    ITEM_META_OPEN +
    projectTag +
    carriedTag +
    "</div>" +
    "</div>" +
    '<div class="item-actions">' +
    '<button type="button" class="icon-btn" data-action="edit" data-id="' +
    esc(item.id) +
    '" aria-label="Изменить на месте: ' +
    esc(shortText(item.text)) +
    '" title="Изменить на месте">' +
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg><span>Изменить</span>' +
    "</button>" +
    '<button type="button" class="icon-btn icon-btn-danger" data-action="delete" data-id="' +
    esc(item.id) +
    '" aria-label="Удалить пункт: ' +
    esc(shortText(item.text)) +
    '" title="Удалить">' +
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg><span>Удалить</span>' +
    "</button>" +
    "</div>" +
    "</li>"
  );
}

function renderCurrentRow(item) {
  if (ui.editingId === item.id) return renderEditingCurrentItem(item);
  return renderCurrentItem(item);
}

function restoreEditorState(list, editorWasFocused, caretPos) {
  const textarea = list.querySelector("#edit-textarea");
  if (!textarea) return;
  textarea.value = ui.editingValue;
  if (!ui.focusEditor && !editorWasFocused) return;
  ui.focusEditor = false;
  textarea.focus();
  const pos = caretPos == null ? textarea.value.length : Math.min(caretPos, textarea.value.length);
  textarea.setSelectionRange(pos, pos);
}

function focusCurrentItemButton(list) {
  if (!ui.focusCurrentId) return;
  const id = ui.focusCurrentId;
  ui.focusCurrentId = null;
  const button = list.querySelector('[data-action="edit"][data-id="' + cssEscape(id) + '"]');
  if (!button) return;
  button.scrollIntoView({ block: "nearest" });
  button.focus();
}

function renderCurrent() {
  const group = getGroup();
  updateCurrentCount(document.getElementById("current-count"), group.current.length);

  const list = document.getElementById(CURRENT_LIST_ID);
  const activeBefore = document.activeElement;
  const editorWasFocused = activeBefore && activeBefore.id === "edit-textarea";
  const caretPos =
    editorWasFocused && typeof activeBefore.selectionStart === "number"
      ? activeBefore.selectionStart
      : null;

  if (group.current.length === 0) {
    list.innerHTML = "";
  } else {
    list.innerHTML = group.current.map(renderCurrentRow).join("");
  }

  document.getElementById("current-empty").hidden = group.current.length !== 0;
  restoreEditorState(list, editorWasFocused, caretPos);
  focusCurrentItemButton(list);
}

function cssEscape(value) {
  if (window.CSS && typeof window.CSS.escape === "function") return window.CSS.escape(value);
  return String(value).replace(/["\\]/g, "\\$&");
}

function renderContext() {
  const select = document.getElementById("group-select");
  select.value = app.activeGroup;
}

function renderAll() {
  renderContext();
  renderUndo();
  renderTabs();
  renderPrevious();
  renderCurrent();
}

function setComposerStatus(text, tone) {
  const el = document.getElementById("composer-status");
  el.textContent = text || "";
  el.className = "composer-status" + (tone === "warn" ? " is-warn" : "");
}

function showToast(message, options) {
  const withUndo = options && options.undo === true;
  const toast = document.getElementById("toast");
  toast.innerHTML =
    "<span>" +
    esc(message) +
    "</span>" +
    (withUndo && getGroup().history.length > 0
      ? '<button type="button" class="toast-undo" data-toast-action="undo">Отменить</button>'
      : "");
  toast.hidden = false;
  toast.classList.add("show");
  clearTimeout(ui.toastTimer);
  ui.toastTimer = setTimeout(function () {
    toast.classList.remove("show");
    ui.toastTimer = setTimeout(function () {
      if (!toast.classList.contains("show")) {
        toast.hidden = true;
        toast.innerHTML = "";
      }
    }, 190);
  }, 4200);
}

function hideToast() {
  const toast = document.getElementById("toast");
  clearTimeout(ui.toastTimer);
  toast.classList.remove("show");
  toast.hidden = true;
  toast.innerHTML = "";
}
