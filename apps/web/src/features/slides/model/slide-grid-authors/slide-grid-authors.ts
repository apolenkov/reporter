import type { ReportSectionReadModel } from "@weeklyreport/shared";

import { initialsFromName } from "../../../../shared/lib/format/user-initials";
import type { CrossAuthorContentRow } from "../../../report-sections";
import type { GridAuthor } from "./slide-grid-rows";

export interface AuthorRoster {
  readonly owner: GridAuthor;
  // Owner first, then foreign authors sorted by name.
  readonly authors: readonly GridAuthor[];
}

export function buildContributorRoster(
  sections: readonly ReportSectionReadModel[],
): readonly GridAuthor[] {
  const contributors = new Map(sections.map((section) => [section.authorId, section]));
  return [...contributors.values()].map((section) => ({
    id: section.authorId,
    name: section.authorName,
    role: section.authorRole,
    initials: initialsFromName(section.authorName),
    isOwner: false,
  }));
}

function foreignAuthorsByName(
  section: ReportSectionReadModel,
  foreign: readonly CrossAuthorContentRow[],
) {
  const foreignById = new Map(
    foreign
      .filter((row) => row.authorId !== section.authorId)
      .map((row) => [row.authorId, { name: row.authorName, role: row.authorRole }]),
  );
  return [...foreignById.entries()].sort(([, a], [, b]) => a.name.localeCompare(b.name));
}

export function buildAuthorRoster(
  section: ReportSectionReadModel,
  foreign: readonly CrossAuthorContentRow[],
): AuthorRoster {
  const foreignAuthors = foreignAuthorsByName(section, foreign);
  const owner = {
    id: section.authorId,
    name: section.authorName,
    role: section.authorRole,
    initials: initialsFromName(section.authorName),
    isOwner: true,
  };
  const authors = [
    owner,
    ...foreignAuthors.map(([id, { name, role }]) => ({
      id,
      name,
      role,
      initials: initialsFromName(name),
      isOwner: false,
    })),
  ];
  return { owner, authors };
}
