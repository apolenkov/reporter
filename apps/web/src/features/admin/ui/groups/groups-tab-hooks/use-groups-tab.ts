"use client";

import { useMemo } from "react";

import { useUrlFilters } from "../../../../../shared/lib/navigation/use-url-filters";
import type { AdminGroupView, AdminUserView } from "../../../model/admin-types/admin-types";
import type { ArchiveFilterValue } from "../groups-tab-header";
import type { GroupDialogState } from "../use-group-dialog-state";
import { useGroupDialogState } from "../use-group-dialog-state";
import { type GroupCommands, useGroupCommands } from "./use-groups-tab-commands";

// only head/admin users may lead a group. Filter the candidate
// dropdown so leads/viewers can't be picked.
function useGroupLeadCandidates(users: AdminUserView[]) {
  const headCandidates = useMemo(
    () => users.filter((u) => u.role === "head" || u.role === "admin"),
    [users],
  );
  const headById = useMemo(() => new Map(headCandidates.map((u) => [u.id, u])), [headCandidates]);
  return { headCandidates, headById };
}

const ARCHIVE_FILTER_VALUES: readonly ArchiveFilterValue[] = ["active", "archived", "all"];

function archiveFilterFrom(value: string): ArchiveFilterValue {
  return ARCHIVE_FILTER_VALUES.find((candidate) => candidate === value) ?? "active";
}

function matchesArchive(group: AdminGroupView, archiveFilter: ArchiveFilterValue): boolean {
  if (archiveFilter === "active") return !group.archived;
  if (archiveFilter === "archived") return group.archived;
  return true;
}

function matchesSearch(group: AdminGroupView, needle: string): boolean {
  if (!needle) return true;
  return [group.name, group.description ?? ""].join(" ").toLowerCase().includes(needle);
}

function matchesGroup(
  group: AdminGroupView,
  needle: string,
  archiveFilter: ArchiveFilterValue,
): boolean {
  return matchesArchive(group, archiveFilter) && matchesSearch(group, needle);
}

function useGroupFilterUrl() {
  return useUrlFilters([
    { name: "search", param: "groupsSearch", fallback: "" },
    {
      name: "archive",
      param: "groupsArchive",
      fallback: "active",
      allowedValues: ARCHIVE_FILTER_VALUES,
    },
  ]);
}

function useGroupFilters(groups: AdminGroupView[]) {
  const url = useGroupFilterUrl();
  const search = url.values.search;
  const archiveFilter = archiveFilterFrom(url.values.archive);

  const filteredGroups = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return groups.filter((group) => matchesGroup(group, needle, archiveFilter));
  }, [groups, search, archiveFilter]);

  return {
    search,
    resetFilters: () => {
      url.resetFilters({ archive: "all" });
    },
    setSearch: (next: string) => {
      url.setFilter("search", next);
    },
    archiveFilter,
    setArchiveFilter: (next: ArchiveFilterValue) => {
      url.setFilter("archive", next);
    },
    filteredGroups,
  };
}

interface GroupsFilters {
  readonly resetFilters: () => void;
  readonly search: string;
  readonly setSearch: (next: string) => void;
  readonly archiveFilter: ArchiveFilterValue;
  readonly setArchiveFilter: (next: ArchiveFilterValue) => void;
  readonly filteredGroups: AdminGroupView[];
}

export interface GroupsTabState {
  readonly headCandidates: AdminUserView[];
  readonly headById: ReadonlyMap<string, AdminUserView>;
  readonly filters: GroupsFilters;
  readonly dialog: GroupDialogState;
  readonly commands: GroupCommands;
  readonly activeGroupCount: number;
}

export function useGroupsTab(groups: AdminGroupView[], users: AdminUserView[]): GroupsTabState {
  const { headCandidates, headById } = useGroupLeadCandidates(users);
  const filters = useGroupFilters(groups);
  const dialog = useGroupDialogState();
  const commands = useGroupCommands(dialog);

  return {
    headCandidates,
    headById,
    filters,
    dialog,
    commands,
    activeGroupCount: groups.filter((group) => !group.archived).length,
  };
}
