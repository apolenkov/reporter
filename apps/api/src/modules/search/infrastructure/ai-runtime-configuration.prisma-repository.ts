import { Inject, Injectable } from "@nestjs/common";
import { AiPromptBundleLifecycle, Prisma } from "@prisma/client";
import {
  AI_PROMPT_SLOT_KEYS,
  aiPromptContentsSchema,
  type AiPromptSlot,
  aiPromptSlotSchema,
} from "@weeklyreport/shared";

import { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";
import {
  type AiComposedPromptSet,
  aiFeaturePromptCatalog,
  composePromptSet,
  REPORT_ASSISTANT_FEATURE_KEY,
  REPORT_ASSISTANT_SERVING_CONTRACT_VERSION,
  revisionSelect,
} from "../../ai-prompts/index.js";
import {
  aiProviderRevisionSelect,
  type StoredAiProviderRevision,
} from "../../ai-provider/index.js";

const providerSelect = aiProviderRevisionSelect;

type ProviderRecord = Prisma.AiProviderConfigurationGetPayload<{
  select: typeof providerSelect;
}>;
type PromptRecord = Prisma.AiPromptBundleRevisionGetPayload<{
  select: typeof revisionSelect;
}>;

interface ActiveSelection {
  readonly provider: ProviderRecord;
  readonly prompt: PromptRecord;
}

export type AiRuntimeConfigurationSnapshot = Readonly<{
  provider: StoredAiProviderRevision;
  featureKey: typeof REPORT_ASSISTANT_FEATURE_KEY;
  promptRevisionId: string;
  servingContractVersion: typeof REPORT_ASSISTANT_SERVING_CONTRACT_VERSION;
  coreContractVersion: string;
  prompts: AiComposedPromptSet;
}>;

const storedProvider = (value: ProviderRecord): StoredAiProviderRevision => value;

const snapshotObject = (value: Prisma.JsonValue): Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Stored AI prompt snapshot is not an object");
  }
  return value;
};

const lockedCore = (value: Prisma.JsonValue): Readonly<Record<AiPromptSlot, string>> => {
  const object = snapshotObject(value);
  return Object.fromEntries(
    AI_PROMPT_SLOT_KEYS.map((slot) => {
      const key = aiPromptSlotSchema.parse(slot);
      const text = object[key];
      if (typeof text !== "string" || text.trim().length === 0) {
        throw new Error("Stored AI prompt core is incomplete");
      }
      return [key, text];
    }),
  ) as Readonly<Record<AiPromptSlot, string>>;
};

const resolvePrompt = (value: PromptRecord): AiComposedPromptSet => {
  const entry = aiFeaturePromptCatalog.require(REPORT_ASSISTANT_FEATURE_KEY);
  if (value.servingContractVersion !== REPORT_ASSISTANT_SERVING_CONTRACT_VERSION) {
    throw new Error("Stored AI prompt has an unsupported serving contract");
  }
  const editable = aiPromptContentsSchema.parse(value.promptContents);
  const composed = composePromptSet(entry, editable, lockedCore(value.lockedCoreSnapshot));
  if (
    value.lifecycle !== AiPromptBundleLifecycle.active ||
    composed.contentHash !== value.effectiveContentHash ||
    composed.coreContractVersion !== value.coreContractVersion ||
    composed.composerVersion !== value.composerVersion
  ) {
    throw new Error("Stored AI prompt is not a valid active snapshot");
  }
  return composed;
};

const readActiveSelection = async (
  transaction: Prisma.TransactionClient,
): Promise<ActiveSelection | null> => {
  const [providerControl, promptControl] = await Promise.all([
    transaction.aiProviderControl.findUnique({
      where: { id: "singleton" },
      include: { activeConfiguration: { select: providerSelect } },
    }),
    transaction.aiFeaturePromptControl.findUnique({
      where: { featureKey: REPORT_ASSISTANT_FEATURE_KEY },
      include: { activeRevision: { select: revisionSelect } },
    }),
  ]);
  const provider = providerControl?.activeConfiguration;
  const prompt = promptControl?.activeRevision;
  if (
    providerControl?.enabled !== true ||
    provider?.lifecycle !== "active" ||
    prompt?.featureKey !== REPORT_ASSISTANT_FEATURE_KEY ||
    prompt.servingContractVersion !== REPORT_ASSISTANT_SERVING_CONTRACT_VERSION
  ) {
    return null;
  }
  return { provider, prompt };
};

/** An active selection whose stored prompt fails validation is not served. */
const configurationSnapshot = ({
  provider,
  prompt,
}: ActiveSelection): AiRuntimeConfigurationSnapshot | null => {
  try {
    const prompts = resolvePrompt(prompt);
    return {
      provider: storedProvider(provider),
      featureKey: REPORT_ASSISTANT_FEATURE_KEY,
      promptRevisionId: prompt.id,
      servingContractVersion: REPORT_ASSISTANT_SERVING_CONTRACT_VERSION,
      coreContractVersion: prompt.coreContractVersion,
      prompts,
    };
  } catch {
    return null;
  }
};

@Injectable()
export class AiRuntimeConfigurationRepository {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async resolveReportAssistant(): Promise<AiRuntimeConfigurationSnapshot | null> {
    const result = await this.prisma.$transaction(readActiveSelection, {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
    });
    return result ? configurationSnapshot(result) : null;
  }
}
