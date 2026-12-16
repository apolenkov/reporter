"use strict";

function buildPreview() {
  const group = getGroup();
  const items = group.current;
  const listHtml =
    items.length === 0
      ? '<p class="doc-empty">Лид ещё не добавил пункты за эту неделю — свод пока пустой.</p>'
      : '<ul class="doc-list">' +
        items
          .map(function (item) {
            return "<li>" + esc(item.text) + "</li>";
          })
          .join("") +
        "</ul>";
  const doc =
    '<div class="report-doc">' +
    '<div class="doc-head">' +
    "<div>" +
    '<div class="doc-kicker">Еженедельный отчёт</div>' +
    '<div class="doc-title">' +
    esc(group.name) +
    "</div>" +
    '<p class="doc-meta">Неделя 14–20 декабря 2026 · Лид: ' +
    esc(group.lead) +
    "</p>" +
    "</div>" +
    '<span class="pill pill-success">Готовый свод</span>' +
    "</div>" +
    '<div class="doc-section">' +
    '<h4>Итоги недели <span class="doc-count">' +
    items.length +
    "</span></h4>" +
    listHtml +
    "</div>" +
    '<p class="doc-foot">Так раздел увидят руководитель и участники отчёта. Черновик лида остаётся редактируемым до реальной отправки, а отправка в этом макете не выполняется.</p>' +
    "</div>";
  document.getElementById("preview-paper").innerHTML = doc;
}

function openPreview() {
  if (ui.previewOpen) return;
  hideToast();
  ui.lastFocus = document.activeElement;
  buildPreview();
  const note = document.getElementById("send-note");
  note.innerHTML = "";
  const modal = document.getElementById("preview-modal");
  modal.hidden = false;
  document.body.classList.add("modal-open");
  ui.previewOpen = true;
  const closeBtn = document.getElementById("preview-close");
  closeBtn.focus();
  const shell = document.getElementById("app-shell");
  shell.inert = true;
  shell.setAttribute("aria-hidden", "true");
}

function closePreview() {
  if (!ui.previewOpen) return;
  const modal = document.getElementById("preview-modal");
  modal.hidden = true;
  document.body.classList.remove("modal-open");
  const shell = document.getElementById("app-shell");
  shell.inert = false;
  shell.removeAttribute("aria-hidden");
  ui.previewOpen = false;
  if (ui.editingId) {
    const textarea = document.getElementById("edit-textarea");
    if (textarea) {
      textarea.focus();
      return;
    }
  }
  const last = ui.lastFocus;
  if (last && typeof last.focus === "function" && document.contains(last) && !last.disabled) {
    last.focus();
  } else {
    const previewBtn = document.getElementById("preview-btn");
    if (previewBtn) previewBtn.focus();
  }
}

function sendMock() {
  const note = document.getElementById("send-note");
  note.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 9v4M12 17h.01"/><path d="M10.3 3.8 2.5 17a2 2 0 0 0 1.7 3h15.6a2 2 0 0 0 1.7-3L13.7 3.8a2 2 0 0 0-3.4 0Z"/></svg>' +
    "<span>Это макет: отправка не выполняется. Ничего не отправлено и не сохранено на сервере.</span>";
}
