"use client";

import type { AiProviderConnectionRole, AiProviderProfile } from "@weeklyreport/shared";
import { Input, Select } from "@weeklyreport/ui/components/ui/forms/controls";
import { Field as SharedField } from "@weeklyreport/ui/components/ui/forms/field";
import type { ReactNode } from "react";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../i18n/provider";
import { profileLabel } from "./ai-provider-configuration-fields.types";

export function Field({
  label,
  hint,
  children,
}: Readonly<{ label: string; hint?: string; children: ReactNode }>): JSX.Element {
  return (
    <SharedField label={label} hint={hint}>
      {children}
    </SharedField>
  );
}

export function SectionHeading({
  title,
  description,
}: Readonly<{ title: string; description: string }>): JSX.Element {
  return (
    <div>
      <h4 className="text-sm font-semibold text-[var(--color-foreground)]">{title}</h4>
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
      <Select
        name={`${connectionRole}.profile`}
        aria-label={
          connectionRole === "generation"
            ? t("fields.generationProfileAria")
            : t("fields.embeddingsProfileAria")
        }
        value={value}
        onChange={(event) => {
          onChange(event.target.value as AiProviderProfile);
        }}
        disabled={busy}
      >
        {profiles.map((profile) => (
          <option key={profile} value={profile}>
            {profileLabel(profile, locale)}
          </option>
        ))}
      </Select>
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
      <Input
        name={`${connectionRole}.baseUrl`}
        type="url"
        aria-label={accessibleLabel}
        value={baseUrl}
        onChange={(event) => {
          onChange(event.target.value);
        }}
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
      <Input
        name={name}
        aria-label={label}
        type="password"
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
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
