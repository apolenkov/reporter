"use strict";

const QUICK_INPUT_ID = "quick-input";
const CURRENT_LIST_ID = "current-list";

const STORAGE_KEY = "weeklyreport-weekly-form-mockup-v1";

const SEED_GROUPS = {
  platform: {
    id: "platform",
    name: "Платформа",
    lead: "Анна Соколова",
    defaultProject: "Платформа",
    previous: [
      {
        id: "p1",
        text: "Собрать обратную связь по новому онбордингу",
        project: "Онбординг",
        done: false,
        transferred: true,
      },
      {
        id: "p2",
        text: "Довести макет недельной формы до кликабельного прототипа",
        project: "Отчёты",
        done: false,
        transferred: false,
      },
      {
        id: "p3",
        text: "Согласовать тексты писем-напоминаний с Мариной",
        project: "Платежи",
        done: false,
        transferred: false,
      },
      {
        id: "p4",
        text: "Проверить контраст статусных плашек на узком экране",
        project: "Отчёты",
        done: true,
        transferred: false,
      },
    ],
    current: [
      {
        id: "c1",
        text: "Собрать обратную связь по новому онбордингу",
        project: "Онбординг",
        carriedFrom: "p1",
      },
      {
        id: "c2",
        text: "Подготовить черновик квартального плана",
        project: "Платежи",
        carriedFrom: null,
      },
      {
        id: "c3",
        text: "Добавить подсказку в пустом состоянии онбординга",
        project: "Онбординг",
        carriedFrom: null,
      },
    ],
    composerDraft: "",
    draftEdit: null,
    history: [],
  },
  growth: {
    id: "growth",
    name: "Рост",
    lead: "Анна Соколова",
    defaultProject: "Рост",
    previous: [
      {
        id: "g1",
        text: "Проверить воронку регистрации на пустых данных",
        project: "Эксперименты",
        done: false,
        transferred: false,
      },
      {
        id: "g2",
        text: "Обновить шаблон письма с итогами недели",
        project: "Коммуникации",
        done: true,
        transferred: false,
      },
    ],
    current: [],
    composerDraft: "",
    draftEdit: null,
    history: [],
  },
};

const ui = {
  mobileWeek: "current",
  selection: { platform: new Set(), growth: new Set() },
  confirmTransfer: false,
  editingId: null,
  editingValue: "",
  editingError: null,
  focusEditor: false,
  focusConfirm: false,
  focusCurrentId: null,
  restorePrevFocusId: null,
  focusUndoAfterDelete: false,
  previewOpen: false,
  lastFocus: null,
  toastTimer: null,
};

const saveUi = { status: "saved", timer: null };
