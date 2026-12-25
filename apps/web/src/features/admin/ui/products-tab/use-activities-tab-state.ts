"use client";

import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import type { ProjectActivity } from "@weeklyreport/shared";
import {
  type Dispatch,
  type RefObject,
  type SetStateAction,
  useMemo,
  useRef,
  useState,
} from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useQueryErrorHandler } from "../../../../shared/hooks/query/use-query-error-handler";
import { mutationFailure } from "../../../../shared/lib/errors/mutation-error-message";
import { useUrlFilters } from "../../../../shared/lib/navigation/use-url-filters";
import { isRecordChangedError } from "../../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { useActivityMutations } from "../../model/activities-tab-mutations";
import {
  type ActivityFormData,
  EMPTY_ACTIVITY_FORM,
  formFromActivity,
  parseJiraAccounts,
} from "../../model/activity-form";
import { expectedUpdatedAtField } from "../../model/admin-form-inputs";
import { closeWhenSettled } from "../../model/mutation-reasons/close-when-settled";
import { dialogActionsWithReset } from "../entity-dialog/use-fresh-admin-record";

function activityOpeners(
  setEditingActivity: Dispatch<SetStateAction<ProjectActivity | null>>,
  setForm: Dispatch<SetStateAction<ActivityFormData>>,
  setShowDialog: Dispatch<SetStateAction<boolean>>,
) {
  return {
    openAdd: () => {
      setEditingActivity(null);
      // No silent group preselection: the admin picks the group explicitly,
      // and canSave blocks an empty picker from submitting.
      setForm({ ...EMPTY_ACTIVITY_FORM });
      setShowDialog(true);
    },
    openEdit: (activity: ProjectActivity) => {
      setEditingActivity(activity);
      setForm(formFromActivity(activity));
      setShowDialog(true);
    },
  };
}

function useActivityDialog() {
  const [showDialog, setShowDialog] = useState(false);
  const [editingActivity, setEditingActivity] = useState<ProjectActivity | null>(null);
  const [form, setForm] = useState<ActivityFormData>(EMPTY_ACTIVITY_FORM);
  const [reloadKey, setReloadKey] = useState(0);

  return {
    showDialog,
    editingActivity,
    form,
    setForm,
    reloadKey,
    closeDialog: () => {
      setShowDialog(false);
    },
    applyFreshActivity: (activity: ProjectActivity) => {
      setEditingActivity(activity);
      setForm(formFromActivity(activity));
      setReloadKey((key) => key + 1);
    },
    ...activityOpeners(setEditingActivity, setForm, setShowDialog),
  };
}

// Finding 17·admin1-9: the archive scope lives in the page URL, like on groups.
const ACTIVITY_ARCHIVE_SCOPES = ["active", "archived", "all"] as const;
export type ActivityArchiveScope = (typeof ACTIVITY_ARCHIVE_SCOPES)[number];
const ACTIVITY_URL_FILTERS = [
  { name: "search", param: "activitiesSearch", fallback: "" },
  {
    name: "archive",
    param: "activitiesArchive",
    fallback: "active",
    allowedValues: ACTIVITY_ARCHIVE_SCOPES,
  },
] as const;

function useActivityFilters(activities: readonly ProjectActivity[]) {
  const url = useUrlFilters(ACTIVITY_URL_FILTERS);
  const localSearch = url.values.search;
  const archiveScope =
    ACTIVITY_ARCHIVE_SCOPES.find((scope) => scope === url.values.archive) ?? "active";

  const needle = localSearch.trim().toLowerCase();
  const filtered = useMemo(() => {
    return needle ? activities.filter((a) => a.name.toLowerCase().includes(needle)) : activities;
  }, [activities, needle]);

  return {
    localSearch,
    isFiltering: needle !== "",
    setLocalSearch: (next: string) => {
      url.setFilter("search", next);
    },
    archiveScope,
    setArchiveScope: (next: ActivityArchiveScope) => {
      url.setFilter("archive", next);
    },
    activeActivities: filtered.filter((a) => !a.archived),
    archivedActivities: filtered.filter((a) => a.archived),
  };
}

function useActivityExpansion() {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  return {
    expandedId,
    toggleExpand: (id: string) => {
      setExpandedId((current) => (current === id ? null : id));
    },
  };
}

type ArchiveMutation = Pick<
  ReturnType<typeof useActivityMutations>["archiveMut"],
  "mutate" | "reset"
>;

function restoreActivity(archiveMut: ArchiveMutation, activity: ProjectActivity) {
  archiveMut.mutate({
    id: activity.id,
    archived: false,
    ...expectedUpdatedAtField(activity.updatedAt?.toISOString()),
  });
}

function archiveRestorer(archiveMut: ArchiveMutation): (activity: ProjectActivity) => void {
  return (activity) => {
    restoreActivity(archiveMut, activity);
  };
}

function useActivityArchive(archiveMut: ArchiveMutation) {
  const [pendingArchive, setPendingArchive] = useState<ProjectActivity | null>(null);
  const archiveTriggerRef = useRef<HTMLElement | null>(null);
  return {
    pendingArchive,
    archiveTriggerRef,
    openArchive: (activity: ProjectActivity, trigger?: HTMLButtonElement) => {
      archiveMut.reset();
      archiveTriggerRef.current = trigger ?? null;
      setPendingArchive(activity);
    },
    closeArchive: () => {
      setPendingArchive(null);
    },
    confirmArchive: () => {
      if (!pendingArchive) return;
      archiveMut.mutate(
        {
          id: pendingArchive.id,
          archived: true,
          ...expectedUpdatedAtField(pendingArchive.updatedAt?.toISOString()),
        },
        closeWhenSettled(() => {
          setPendingArchive(null);
        }),
      );
    },
    handleRestore: archiveRestorer(archiveMut),
  };
}

interface ActivitiesTabState {
  readonly showDialog: boolean;
  readonly editingActivity: ProjectActivity | null;
  readonly form: ActivityFormData;
  readonly setForm: Dispatch<SetStateAction<ActivityFormData>>;
  readonly reloadKey: number;
  readonly recordChanged: boolean;
  readonly showLatest: () => Promise<void>;
  readonly closeDialog: () => void;
  readonly openAdd: () => void;
  readonly openEdit: (activity: ProjectActivity) => void;
  readonly localSearch: string;
  readonly isFiltering: boolean;
  readonly setLocalSearch: (next: string) => void;
  readonly archiveScope: ActivityArchiveScope;
  readonly setArchiveScope: (next: ActivityArchiveScope) => void;
  readonly activeActivities: ProjectActivity[];
  readonly archivedActivities: ProjectActivity[];
  readonly expandedId: string | null;
  readonly toggleExpand: (id: string) => void;
  readonly pendingArchive: ProjectActivity | null;
  readonly archiveTriggerRef: RefObject<HTMLElement | null>;
  readonly openArchive: (activity: ProjectActivity, trigger?: HTMLButtonElement) => void;
  readonly closeArchive: () => void;
  readonly confirmArchive: () => void;
  readonly handleRestore: (activity: ProjectActivity) => void;
  readonly handleSave: () => void;
  readonly canSave: boolean;
  readonly isLoading: boolean;
  /** The list never loaded; a failed refresh is reported by `stale` instead. */
  readonly isError: boolean;
  readonly stale: { readonly updatedAt: number; readonly retrying: boolean } | null;
  readonly retry: () => void;
  readonly isSaving: boolean;
  readonly saveFailure: string | undefined;
  readonly isArchiving: boolean;
  readonly archiveFailure: string | undefined;
  readonly restoringId: string | undefined;
}

function useActivitiesList() {
  const trpc = useTRPC();
  const query = useQuery(trpc.projectActivity.list.queryOptions());
  // Log-only: the tab already surfaces the failure via AdminQueryIssue.
  useQueryErrorHandler(query, {
    component: "ActivitiesTab",
    event: "admin.activities.load_failed",
    procedure: "projectActivity.list",
  });
  return query;
}

type ActivitiesQuery = UseQueryResult<readonly ProjectActivity[], unknown>;

function listState(query: ActivitiesQuery) {
  return {
    isLoading: query.isLoading,
    isError: query.isError && query.data === undefined,
    stale:
      query.isError && query.data !== undefined
        ? { updatedAt: query.dataUpdatedAt, retrying: query.isFetching }
        : null,
    retry: () => {
      void query.refetch().catch(() => undefined);
    },
  };
}

interface ActivityDialog {
  readonly form: ActivityFormData;
  readonly editingActivity: ProjectActivity | null;
  readonly applyFreshActivity: (activity: ProjectActivity) => void;
}
type ActivityMutations = ReturnType<typeof useActivityMutations>;

function saveActivity(
  { form, editingActivity }: ActivityDialog,
  { createMut, updateMut }: ActivityMutations,
) {
  if (form.groupId === null) return;
  const payload = {
    name: form.name.trim(),
    groupId: form.groupId,
    linkedProductIds: [...form.linkedProductIds],
    jiraAccounts: parseJiraAccounts(form.jiraAccounts),
  };
  if (editingActivity) {
    updateMut.mutate({
      ...payload,
      id: editingActivity.id,
      ...expectedUpdatedAtField(editingActivity.updatedAt?.toISOString()),
    });
  } else {
    createMut.mutate(payload);
  }
}

async function loadLatest(dialog: ActivityDialog, query: ActivitiesQuery, resetUpdate: () => void) {
  const editing = dialog.editingActivity;
  if (!editing) return;
  // Without throwOnError a failed read returns the old cached list as fresh.
  const result = await query.refetch({ throwOnError: true });
  const fresh = (result.data ?? []).find((activity) => activity.id === editing.id);
  if (!fresh) throw new Error("Activity was not found while loading fresh data");
  dialog.applyFreshActivity(fresh);
  resetUpdate();
}

function resetSaving({ createMut, updateMut }: ActivityMutations) {
  createMut.reset();
  updateMut.reset();
}

// Command factories: bind the current render's state so the hook below stays
// inside the per-function line budget with one-line entries.
function savingResetter(mutations: ActivityMutations): () => void {
  return () => {
    resetSaving(mutations);
  };
}

function saveDispatcher(dialog: ActivityDialog, mutations: ActivityMutations): () => void {
  return () => {
    saveActivity(dialog, mutations);
  };
}

function savingState(dialog: ActivityDialog, { createMut, updateMut }: ActivityMutations) {
  const error = dialog.editingActivity ? updateMut.error : createMut.error;
  return { error, isSaving: createMut.isPending || updateMut.isPending };
}

export function useActivitiesTabState(): ActivitiesTabState {
  const t = useTranslations("adminCore");
  const activitiesQuery = useActivitiesList();
  const dialog = useActivityDialog();
  const filters = useActivityFilters(activitiesQuery.data ?? []);
  const expansion = useActivityExpansion();
  const mutations = useActivityMutations(dialog.closeDialog);
  const { updateMut, archiveMut } = mutations;
  const archive = useActivityArchive(archiveMut);
  const saving = savingState(dialog, mutations);
  return {
    ...dialog,
    ...dialogActionsWithReset(dialog, savingResetter(mutations)),
    ...filters,
    ...expansion,
    ...archive,
    ...listState(activitiesQuery),
    recordChanged: isRecordChangedError(updateMut.error),
    showLatest: () => loadLatest(dialog, activitiesQuery, updateMut.reset),
    handleSave: saveDispatcher(dialog, mutations),
    // groupId is a required uuid on the wire — an empty picker must not submit.
    canSave: dialog.form.name.trim().length > 0 && dialog.form.groupId !== null,
    isSaving: saving.isSaving,
    saveFailure: mutationFailure(saving.error, t("activities.toastSaveFailed")),
    isArchiving: archiveMut.isPending,
    archiveFailure: mutationFailure(archiveMut.error, t("activities.toastArchiveFailed")),
    restoringId: archiveMut.isPending ? archiveMut.variables.id : undefined,
  };
}
