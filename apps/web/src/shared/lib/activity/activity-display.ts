import { hasVisibleText, type ReportSectionReadModel } from "@weeklyreport/shared";

// Single owner of the weekly-title rule: a non-blank override wins, otherwise
// the catalogue name. Consumers must use this instead of reading activityName
// or titleOverride directly so a published snapshot stays label-consistent.

/** Minimal shape both the read model and its projections satisfy. */
export interface ActivityTitleFields {
  readonly activityName: string;
  readonly titleOverride?: string | null | undefined;
}

/** Effective activity title for any live or frozen projection. */
export function activityDisplayTitle(activity: ActivityTitleFields): string {
  const override = activity.titleOverride?.trim();
  // A blank override counts as no override.
  return override === undefined || override === "" ? activity.activityName : override;
}

/** Preserve each author's visible weekly note in section order. */
export function weeklyProjectNote(
  sections: readonly ReportSectionReadModel[],
  projectId: string,
): string {
  return sections
    .flatMap(({ projects }) =>
      projects
        .filter((project) => project.projectId === projectId)
        .map((project) =>
          typeof project.note === "string" && hasVisibleText(project.note)
            ? project.note.trim()
            : "",
        ),
    )
    .filter((text) => text !== "")
    .join(" · ");
}
