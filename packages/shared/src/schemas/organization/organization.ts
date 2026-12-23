import { z } from "zod";

import { resolvableTimeZoneSchema } from "../report-assistant-search-plan/time-zone.schema.js";

/** Canonical identity of the seeded Organization singleton. */
export const ORGANIZATION_SINGLETON_ID = "singleton";

/** Maximum accepted length of the compact organization brand. */
export const MAX_SHORT_NAME_LENGTH = 16;
/** Maximum accepted length of the full organization brand. */
export const MAX_FULL_NAME_LENGTH = 200;

// `<`/`>` are HTML tag delimiters and carry no legitimate brand meaning. Apply
// the same safe charset to writes and reads so every persisted/public value has
// one current contract; out-of-contract stored data fails validation.
const orgBrandString = (max: number) =>
  z
    .string()
    .min(1)
    .max(max)
    .refine((value) => value.trim().length > 0, {
      error: "must not be blank",
    })
    .refine((v) => !v.includes("<") && !v.includes(">"), {
      error: "must not contain '<' or '>'",
    });

/**
 * Canonical singleton organization identity with display-safe brand limits.
 */
export const organizationSchema = z
  .object({
    id: z.literal(ORGANIZATION_SINGLETON_ID),
    shortName: orgBrandString(MAX_SHORT_NAME_LENGTH),
    fullName: orgBrandString(MAX_FULL_NAME_LENGTH),
    createdAt: z.coerce.date(),
    updatedAt: z.coerce.date(),
  })
  .readonly();

/**
 * Brand update input; the singleton identity is implicit and cannot be addressed by clients.
 */
export const organizationUpdateSchema = z
  .object({
    shortName: orgBrandString(MAX_SHORT_NAME_LENGTH),
    fullName: orgBrandString(MAX_FULL_NAME_LENGTH),
  })
  .readonly();

/**
 * Anonymous organization projection excluding persistence identity and timestamps.
 */
export const organizationPublicSchema = z
  .object({
    shortName: orgBrandString(MAX_SHORT_NAME_LENGTH),
    fullName: orgBrandString(MAX_FULL_NAME_LENGTH),
  })
  .readonly();

/**
 * Organization identity hydrated for a session: brand plus the organization
 * clock every screen formats moments in. The anonymous public projection stays
 * brand-only.
 */
export const sessionOrganizationSchema = z
  .object({
    shortName: orgBrandString(MAX_SHORT_NAME_LENGTH),
    fullName: orgBrandString(MAX_FULL_NAME_LENGTH),
    timeZone: resolvableTimeZoneSchema,
  })
  .readonly();

/** Persisted singleton organization identity. */
export type Organization = z.infer<typeof organizationSchema>;
/** Brand fields accepted for the implicit organization singleton. */
export type OrganizationUpdate = z.infer<typeof organizationUpdateSchema>;
/** Anonymous organization brand projection. */
export type OrganizationPublic = z.infer<typeof organizationPublicSchema>;
/** Hydrated organization identity and clock carried by a session. */
export type SessionOrganization = z.infer<typeof sessionOrganizationSchema>;

/**
 * Immutable brand snapshot carried by asynchronous rendering jobs.
 */
export type OrganizationBrand = z.infer<typeof organizationPublicSchema>;

/**
 * Tenant-neutral placeholder used only before validated organization data is available.
 */
export const DEFAULT_ORGANIZATION_IDENTITY: OrganizationPublic = Object.freeze({
  shortName: "ORG",
  fullName: "Organization",
});
