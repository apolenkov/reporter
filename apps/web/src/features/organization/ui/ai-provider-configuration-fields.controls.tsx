"use client";

import type { AiProviderConnectionRole, AiProviderProfile } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../i18n/provider";
import { profileLabel } from "./ai-provider-configuration-fields.types";

export const FIELD_CLASS =
  "mt-1.5 h-10 w-full rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-white px-3 text-sm text-[var(--color-foreground)] shadow-xs outline-none transition focus:border-[var(--color-brand-accent)] focus:ring-2 focus:ring-[var(--color-ring)] disabled:cursor-not-allowed disabled:bg-[var(--color-surface-hover)] disabled:text-[var(--color-muted-foreground)]";

export function Field({
  label,
  hint,
  children,
}: Readonly<{ label: string; hint?: string; children: ReactNode }>): JSX.Element {
  return (
    <label className="block text-sm font-medium text-[var(--color-foreground)]">
      {label}
      {children}
      {hint && (
        <span className="mt-1 block text-compact leading-4 font-normal text-[var(--color-muted-foreground)]">
          {hint}
        </span>
      )}
    </label>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  description,
}: Readonly<{ eyebrow: string; title: string; description: string }>): JSX.Element {
  return (
    <div>
      <p className="text-xs font-semibold tracking-[0.12em] text-[var(--color-brand-accent)] uppercase">
        {eyebrow}
      </p>
      <h4 className="mt-1 text-sm font-semibold text-[var(--color-foreground)]">{title}</h4>
      <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">{description}</p>
    </div>
  );
}

export function ProfileField({
  connectionRole,
  value,
  profiles,
  busy,
  onChange,
}: Readonly<{
  connectionRole: AiProviderConnectionRole;
  value: AiProviderProfile;
  profiles: readonly AiProviderProfile[];
  busy: boolean;
  onChange: (value: AiProviderProfile) => void;
}>): JSX.Element {
  const t = useTranslations("adminAi");
  const locale = useAppLocale();
  return (
    <Field label={t("fields.provider")}>
      <select
        name={`${connectionRole}.profile`}
        aria-label={
          connectionRole === "generation"
            ? t("fields.generationProfileAria")
            : t("fields.embeddingsProfileAria")
        }
        className={FIELD_CLASS}
        value={value}
        onChange={(event) => onChange(event.target.value as AiProviderProfile)}
        disabled={busy}
      >
        {profiles.map((profile) => (
          <option key={profile} value={profile}>
            {profileLabel(profile, locale)}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function EndpointField({
  connectionRole,
  baseUrl,
  busy,
  onChange,
}: Readonly<{
  connectionRole: AiProviderConnectionRole;
  baseUrl: string;
  busy: boolean;
  onChange: (value: string) => void;
}>): JSX.Element {
  const t = useTranslations("adminAi");
  const accessibleLabel =
    connectionRole === "generation"
      ? t("fields.generationEndpointAria")
      : t("fields.embeddingsEndpointAria");
  return (
    <Field label={t("fields.endpoint")}>
      <input
        name={`${connectionRole}.baseUrl`}
        type="url"
        aria-label={accessibleLabel}
        className={FIELD_CLASS}
        value={baseUrl}
        onChange={(event) => onChange(event.target.value)}
        disabled={busy}
        placeholder={t("fields.endpointPlaceholder")}
      />
    </Field>
  );
}

export function CredentialField({
  name,
  label,
  value,
  configured,
  busy,
  onChange,
}: Readonly<{
  name: string;
  label: string;
  value: string;
  configured: boolean;
  busy: boolean;
  onChange: (value: string) => void;
}>): JSX.Element {
  const t = useTranslations("adminAi");
  return (
    <Field
      label={label}
      hint={configured ? t("fields.credentialKeepHint") : t("fields.credentialEncryptHint")}
    >
      <input
        name={name}
        aria-label={label}
        className={FIELD_CLASS}
        type="password"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={busy}
        placeholder={
          configured
            ? t("fields.credentialSavedPlaceholder")
            : t("fields.credentialPastePlaceholder")
        }
        autoComplete="new-password"
      />
    </Field>
  );
}
