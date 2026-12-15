/**
 * Structured full-name helpers (surname-first); denormalized `name` recomputed on write.
 * See `structured-user-name` / `user-name-display`.
 */

/** Surname-first full-name parts: lastName, firstName, optional middleName (patronymic). */
export interface UserNameParts {
  readonly lastName: string;
  readonly firstName: string;
  readonly middleName?: string | null;
}

function firstLetter(part?: string | null): string {
  const trimmed = (part ?? "").trim();
  return Array.from(trimmed)[0] ?? "";
}

/**
 * Canonical display name: surname-first, single-spaced; omit absent patronymic.
 * e.g. "Petrov Alexey Ivanovich" / "Petrov Alexey".
 */
export function composeName(parts: UserNameParts): string {
  return [parts.lastName, parts.firstName, parts.middleName]
    .map((part) => (part ?? "").trim())
    .filter((part) => part.length > 0)
    .join(" ");
}

/**
 * Short form: surname + given/patronymic initials, e.g. "Beryozov A.V."
 * or "Beryozov A." when there is no patronymic.
 */
export function shortName(parts: UserNameParts): string {
  const surname = parts.lastName.trim();
  const initials = [parts.firstName, parts.middleName]
    .map(firstLetter)
    .filter((letter) => letter.length > 0)
    .map((letter) => `${letter.toUpperCase()}.`)
    .join("");
  return [surname, initials].filter(Boolean).join(" ");
}

/**
 * Avatar initials from a plain name: first + second token (surname-first),
 * not first+last. Single token → first two letters. Fallback for SAML stubs.
 */
export function initialsFromName(name: string): string {
  const [first, second] = name.trim().split(/\s+/).filter(Boolean);
  if (first === undefined) return "";
  if (second === undefined) return Array.from(first).slice(0, 2).join("").toUpperCase();
  return `${firstLetter(first)}${firstLetter(second)}`.toUpperCase();
}

/**
 * Short "Surname I.O." from a plain surname-first name string: the surname plus
 * the initials of at most the first two following tokens, the same "first and
 * second token" rule as `initialsFromName`. Compound given names are not
 * recognized in a plain string; structured parts go through `shortName`.
 * Surface usage: see `user-name-display`.
 */
export function shortNameFromName(name: string): string {
  const [surname, ...rest] = name.trim().split(/\s+/).filter(Boolean);
  if (surname === undefined) return "";
  if (rest.length === 0) return surname;
  const initials = rest
    .slice(0, 2)
    .map((token) => `${firstLetter(token).toUpperCase()}.`)
    .join("");
  return `${surname} ${initials}`;
}

/**
 * Avatar initials preferring structured parts; fall back to name-string
 * heuristic when parts are absent (SAML-stub case).
 */
export function initials(input: {
  readonly lastName?: string | null | undefined;
  readonly firstName?: string | null | undefined;
  readonly name?: string | null | undefined;
}): string {
  const fromParts = `${firstLetter(input.lastName)}${firstLetter(input.firstName)}`.toUpperCase();
  if (fromParts) return fromParts;
  return initialsFromName(input.name ?? "");
}
