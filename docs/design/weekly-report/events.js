"use strict";

// Event wiring
document.getElementById("group-select").addEventListener("change", function (event) {
  const next = event.target.value;
  if (!app.groups[next] || next === app.activeGroup) return;
  app.activeGroup = next;
  syncInputFromGroup();
  persist({ quiet: true });
  renderAll();
});

document.getElementById("tab-previous").addEventListener("click", function () {
  setMobileWeek("previous", false);
});
document.getElementById("tab-current").addEventListener("click", function () {
  setMobileWeek("current", false);
});

document.querySelector(".week-switch").addEventListener("keydown", function (event) {
  const keys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"];
  if (!keys.includes(event.key)) return;
  const isPrev = ui.mobileWeek === "previous";
  let next = isPrev ? "previous" : "current";
  if (event.key === "ArrowLeft" || event.key === "ArrowUp" || event.key === "Home")
    next = "previous";
  if (event.key === "ArrowRight" || event.key === "ArrowDown" || event.key === "End")
    next = "current";
  event.preventDefault();
  setMobileWeek(next, true);
});

document.getElementById(QUICK_INPUT_ID).addEventListener("keydown", function (event) {
  if (event.key === "Enter" && !event.isComposing) {
    event.preventDefault();
    addFromInput();
  }
});

document.getElementById(QUICK_INPUT_ID).addEventListener("input", function (event) {
  getGroup().composerDraft = event.target.value;
  setComposerStatus("", "");
  persist();
});

document.getElementById(QUICK_INPUT_ID).addEventListener("paste", function (event) {
  const clipboard = event.clipboardData || window.clipboardData;
  if (!clipboard) return;
  const text = clipboard.getData("text/plain");
  if (!/[\r\n]/.test(text)) return;
  event.preventDefault();
  const input = event.target;
  const parts = splitLines(text);
  if (parts.lines.length === 0) {
    setComposerStatus("В буфере только пустые строки — ничего не добавлено.", "warn");
    input.focus();
    return;
  }
  const existing = input.value.trim();
  if (existing) {
    parts.lines[0] = existing + " " + parts.lines[0];
  }
  addItems(parts.lines, {
    kind: "paste",
    rawCount: parts.rawCount,
    emptyCount: parts.emptyCount,
  });
  input.focus();
});

document.getElementById("add-btn").addEventListener("click", function () {
  addFromInput();
  document.getElementById(QUICK_INPUT_ID).focus();
});

document.getElementById("undo-btn").addEventListener("click", undo);

document.getElementById("preview-btn").addEventListener("click", openPreview);
document.getElementById("preview-close").addEventListener("click", closePreview);
document.getElementById("send-btn").addEventListener("click", sendMock);
document.getElementById("preview-modal").addEventListener("click", function (event) {
  if (event.target === event.currentTarget) closePreview();
});

document
  .getElementById("previous-count")
  .closest("section")
  .addEventListener("click", function (event) {
    const target = event.target.closest("[data-action]");
    if (!target) return;
    const action = target.getAttribute("data-action");
    if (action === "select-all") selectAll();
    else if (action === "clear-selection") clearSelection();
    else if (action === "ask-transfer") askTransfer();
    else if (action === "cancel-transfer") cancelTransfer();
    else if (action === "confirm-transfer") confirmTransfer();
  });

document.getElementById("prev-list").addEventListener("change", function (event) {
  const box = event.target.closest("input[data-prev-id]");
  if (!box) return;
  const id = box.getAttribute("data-prev-id");
  const selection = getSelection();
  if (box.checked) selection.add(id);
  else selection.delete(id);
  ui.confirmTransfer = false;
  ui.restorePrevFocusId = id;
  renderPrevious();
});

document.getElementById(CURRENT_LIST_ID).addEventListener("click", function (event) {
  const target = event.target.closest("[data-action]");
  if (!target) return;
  const action = target.getAttribute("data-action");
  if (action === "edit") startEdit(target.getAttribute("data-id"));
  else if (action === "delete") deleteItem(target.getAttribute("data-id"));
  else if (action === "save-edit") saveEdit();
  else if (action === "cancel-edit") cancelEdit();
});

document.getElementById(CURRENT_LIST_ID).addEventListener("input", function (event) {
  if (event.target.id !== "edit-textarea") return;
  ui.editingValue = event.target.value;
  ui.editingError = null;
  const group = getGroup();
  if (ui.editingId)
    group.draftEdit = {
      itemId: ui.editingId,
      value: event.target.value,
    };
  const dirty = document.getElementById("edit-dirty");
  const item = group.current.find(function (entry) {
    return entry.id === ui.editingId;
  });
  if (dirty && item) dirty.hidden = ui.editingValue === item.text;
  const error = document.getElementById("edit-error");
  if (error) {
    error.hidden = true;
    error.textContent = "";
  }
  persist();
});

document.getElementById(CURRENT_LIST_ID).addEventListener("keydown", function (event) {
  if (event.target.id !== "edit-textarea") return;
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    saveEdit();
  } else if (event.key === "Escape") {
    event.preventDefault();
    cancelEdit();
  }
});

document.getElementById("toast").addEventListener("click", function (event) {
  const target = event.target.closest("[data-toast-action]");
  if (target && target.getAttribute("data-toast-action") === "undo") undo();
});

document.addEventListener("keydown", function (event) {
  if (!ui.previewOpen) return;
  if (event.key === "Escape") {
    event.preventDefault();
    closePreview();
    return;
  }
  if (event.key !== "Tab") return;
  const dialog = document.querySelector(".preview-dialog");
  const focusable = Array.from(
    dialog.querySelectorAll(
      'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    ),
  ).filter(function (el) {
    return el.offsetParent !== null || el === document.activeElement;
  });
  if (focusable.length === 0) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (
    event.shiftKey &&
    (document.activeElement === first || !dialog.contains(document.activeElement))
  ) {
    event.preventDefault();
    last.focus();
  } else if (
    !event.shiftKey &&
    (document.activeElement === last || !dialog.contains(document.activeElement))
  ) {
    event.preventDefault();
    first.focus();
  }
});

// Seed persistence and initial paint
syncInputFromGroup();
if (isFresh) {
  try {
    app.savedAt = new Date().toISOString();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(app));
    saveUi.status = "saved";
  } catch {
    saveUi.status = "error";
  }
}
renderSaveBadge();
renderAll();
