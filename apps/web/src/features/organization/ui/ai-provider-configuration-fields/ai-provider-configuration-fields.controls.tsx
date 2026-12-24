"use client";

import type { AiProviderConnectionRole, AiProviderProfile } from "@weeklyreport/shared";
import { Input, Select } from "@weeklyreport/ui/components/ui/forms/controls";
import { Field as SharedField } from "@weeklyreport/ui/components/ui/forms/field";
import type { ReactNode } from "react";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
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

type ProfileFieldProps = Readonly<{
  connectionRole: AiProviderConnectionRole;
  value: AiProviderProfile;
  profiles: readonly AiProviderProfile[];
  busy: boolean;
  onChange: (value: AiProviderProfile) => void;
}>;

function ProfileOptions({ profiles }: Pick<ProfileFieldProps, "profiles">) {
  const locale = useAppLocale();
  return profiles.map((profile) => (
    <option key={profile} value={profile}>
      {profileLabel(profile, locale)}
    </option>
  ));
}

export function ProfileField({
  connectionRole,
  value,
  profiles,
  busy,
  onChange,
}: ProfileFieldProps): JSX.Element {
  const t = useTranslations("adminAi");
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
        <ProfileOptions profiles={profiles} />
      </Select>
    </Field>
  );
}

type EndpointFieldProps = Readonly<{
  connectionRole: AiProviderConnectionRole;
  baseUrl: string;
  busy: boolean;
  onChange: (value: string) => void;
}>;

export function EndpointField(props: EndpointFieldProps): JSX.Element {
  const { connectionRole, onChange } = props;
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
        value={props.baseUrl}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        disabled={props.busy}
        placeholder={t("fields.endpointPlaceholder")}
      />
    </Field>
  );
}

type CredentialFieldProps = Readonly<{
  name: string;
  label: string;
  value: string;
  configured: boolean;
  busy: boolean;
  onChange: (value: string) => void;
}>;

export function CredentialField(props: CredentialFieldProps): JSX.Element {
  const { label, configured, onChange } = props;
  const t = useTranslations("adminAi");
  return (
    <Field
      label={label}
      hint={configured ? t("fields.credentialKeepHint") : t("fields.credentialEncryptHint")}
    >
      <Input
        name={props.name}
        aria-label={label}
        type="password"
        value={props.value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        disabled={props.busy}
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
