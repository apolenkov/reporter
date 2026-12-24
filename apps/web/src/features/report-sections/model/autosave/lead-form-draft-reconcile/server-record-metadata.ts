import type { ReportSectionReadModel } from "@weeklyreport/shared";

import { encodeAutosaveComparisonKey } from "../autosave-stable-stringify";

type SectionItem = ReportSectionReadModel["items"][number];
type SectionRisk = ReportSectionReadModel["risks"][number];
type SectionDecision = ReportSectionReadModel["decisions"][number];
type SectionRecord = SectionItem | SectionRisk | SectionDecision;

function itemIdentity(item: SectionItem): string | null {
  if (item.stableId) return `stable:${item.stableId}`;
  return item.id ? `id:${item.id}` : null;
}

// Reviewer feedback arrives on a record without moving the section version, so a
// refetch that produces the same draft payload still has to refresh it — the
// lead surface renders comments from the draft, not from the server copy.
function commentsKey(comments: SectionRecord["comments"]): string {
  return encodeAutosaveComparisonKey(comments ?? []);
}

function mergeServerComments<T extends SectionRecord>(
  current: readonly T[],
  server: readonly T[],
): readonly T[] {
  if (current.length === 0) return current;
  const serverItems = new Map<string, T>();
  for (const record of server) {
    const identity = itemIdentity(record as SectionItem);
    if (identity !== null) serverItems.set(identity, record);
  }
  const merged = current.map((record) => {
    const identity = itemIdentity(record as SectionItem);
    const serverRecord = identity === null ? undefined : serverItems.get(identity);
    if (
      serverRecord?.comments === undefined ||
      commentsKey(serverRecord.comments) === commentsKey(record.comments)
    ) {
      return record;
    }
    return { ...record, comments: serverRecord.comments };
  });
  return merged.some((record, index) => record !== current[index]) ? merged : current;
}

function itemMetadataKey(
  item: SectionItem,
  comments: SectionItem["comments"] = item.comments,
): string {
  return encodeAutosaveComparisonKey({
    resolution: item.resolution,
    outcomeHistory: item.outcomeHistory,
    comments: comments ?? [],
  });
}

function withServerMetadata(
  item: SectionItem,
  serverItems: ReadonlyMap<string, SectionItem>,
): SectionItem {
  const identity = itemIdentity(item);
  const serverItem = identity === null ? undefined : serverItems.get(identity);
  if (serverItem === undefined) return item;
  // An absent `comments` key means the server projection does not carry
  // reviewer feedback; keeping the draft's array avoids clearing it.
  const comments = serverItem.comments ?? item.comments;
  if (itemMetadataKey(serverItem, comments) === itemMetadataKey(item)) {
    return item;
  }
  return {
    ...item,
    resolution: serverItem.resolution,
    outcomeHistory: serverItem.outcomeHistory,
    comments,
  };
}

function itemsByIdentity(items: readonly SectionItem[]): Map<string, SectionItem> {
  return new Map(
    items.flatMap((item) => {
      const identity = itemIdentity(item);
      return identity === null ? [] : [[identity, item] as const];
    }),
  );
}

export function reconcileServerRecordMetadata(
  current: ReportSectionReadModel | null,
  serverSection: ReportSectionReadModel,
): ReportSectionReadModel | null {
  if (current?.reportSectionId !== serverSection.reportSectionId) return current;
  const serverItems = itemsByIdentity(serverSection.items);
  const items = current.items.map((item) => withServerMetadata(item, serverItems));
  const risks = mergeServerComments(current.risks, serverSection.risks);
  const decisions = mergeServerComments(current.decisions, serverSection.decisions);
  const projects = reconcileStageOwnership(current.projects, serverSection.projects);
  const itemsChanged = items.some((item, index) => item !== current.items[index]);
  return itemsChanged ||
    risks !== current.risks ||
    decisions !== current.decisions ||
    projects !== current.projects
    ? {
        ...current,
        items: itemsChanged ? items : current.items,
        risks,
        decisions,
        projects,
      }
    : current;
}

// Ownership is server metadata, not authored status. Refresh it even when the
// save payload is unchanged, without replacing any local project or item text.
function reconcileStageOwnership(
  current: ReportSectionReadModel["projects"],
  server: ReportSectionReadModel["projects"],
): ReportSectionReadModel["projects"] {
  const byId = new Map(server.map((project) => [project.projectId, project]));
  const projects = current.map((project) => {
    const incoming = byId.get(project.projectId);
    if (!incoming) return project;
    const localStages = new Map(project.ownedStages.map((stage) => [stage.stageId, stage]));
    const ownedStages = incoming.ownedStages.map((stage) => {
      const local = localStages.get(stage.stageId);
      return local ? { ...stage, status: local.status } : stage;
    });
    if (
      encodeAutosaveComparisonKey(project.ownedStages) === encodeAutosaveComparisonKey(ownedStages)
    )
      return project;
    return { ...project, ownedStages };
  });
  return projects.some((project, index) => project !== current[index]) ? projects : current;
}
