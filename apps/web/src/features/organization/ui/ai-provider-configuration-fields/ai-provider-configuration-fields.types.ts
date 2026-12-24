import type {
  AiProviderConfigurationRead,
  AiProviderProfile,
  AiProviderReasoningMode,
} from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";

export const CUSTOM_PROVIDER_PROFILE = "custom-openai-compatible" as const;

const PROFILE_KEYS = {
  mistral: "profiles.mistral",
  openrouter: "profiles.openrouter",
  openai: "profiles.openai",
  groq: "profiles.groq",
  jina: "profiles.jina",
  [CUSTOM_PROVIDER_PROFILE]: "profiles.customOpenaiCompatible",
} as const satisfies Readonly<Record<AiProviderProfile, string>>;

export const profileLabel = (profile: AiProviderProfile, locale: AppLocale = "en"): string =>
  createTranslatorFor(locale, "adminAi")(PROFILE_KEYS[profile]);

export interface AiProviderFormState {
  generation: {
    profile: AiProviderProfile;
    baseUrl: string;
    plannerModel: string;
    answerModel: string;
    reasoningMode: AiProviderReasoningMode;
    reasoningCustomValue: string;
    credential: string;
  };
  embeddings: {
    mode: "reuse_generation" | "separate";
    profile: AiProviderProfile;
    baseUrl: string;
    model: string;
    credential: string;
  };
}

export const hasPendingExecution = (revision: AiProviderConfigurationRead | null): boolean => {
  const state = revision?.latestExecution?.state;
  return state === "queued" || state === "running";
};

export const embeddingDimensionsLabel = (
  dimensions: number | null,
  locale: AppLocale = "en",
): string =>
  dimensions === null ? createTranslatorFor(locale, "adminAi")("notMeasured") : String(dimensions);

export function fieldUpdater<T extends object>(form: T, onChange: (value: T) => void) {
  return <K extends keyof T>(key: K, value: T[K]): void => {
    onChange({ ...form, [key]: value });
  };
}
