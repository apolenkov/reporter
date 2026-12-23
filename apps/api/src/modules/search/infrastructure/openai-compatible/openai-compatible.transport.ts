import type {
  ReportAssistantProviderOperation,
  ReportAssistantTokenUsage,
} from "../../application/report-assistant/report-assistant.ports.js";
import {
  PROVIDER_RESPONSE_INCOMPLETE,
  ReportAssistantProviderError,
} from "../../application/report-assistant/report-assistant.ports.js";
import {
  ProviderResponseTooLargeError,
  readProviderResponseBody,
} from "./openai-compatible.response-body.js";
import { withTransientRetry } from "./openai-compatible.retry.js";
import { normalizedUsage } from "./openai-compatible.usage.js";

const RETRYABLE_STATUS_MIN = 500;
const RATE_LIMIT_STATUS = 429;
const MAX_PROVIDER_ERROR_CODE_LENGTH = 100;
const MILLISECONDS_PER_SECOND = 1000;
type OpenAiCompatibleMessage = Readonly<{
  role: "system" | "user" | "assistant";
  content: string;
}>;
type OpenAiCompatibleTool = Readonly<Record<string, unknown>>;
type JsonObjectResponseFormat = Readonly<{ type: "json_object" }>;

export type OpenAiCompatibleChatRequest = Readonly<{
  model: string;
  maxTokens: number;
  messages: readonly OpenAiCompatibleMessage[];
  tools?: readonly OpenAiCompatibleTool[];
  toolChoice?: unknown;
  parallelToolCalls?: boolean;
  responseFormat?: JsonObjectResponseFormat;
  reasoningEffort?: string;
  reasoning?: Readonly<{ effort: string }>;
  temperature?: number;
}>;

export type OpenAiCompatibleChatResponse = Readonly<{
  choices?: readonly Readonly<{
    finish_reason?: unknown;
    message?: Readonly<{
      content?: unknown;
      tool_calls?: readonly Readonly<{
        function?: Readonly<{ name?: unknown; arguments?: unknown }>;
      }>[];
    }>;
  }>[];
  usage?: Readonly<{
    prompt_tokens?: unknown;
    completion_tokens?: unknown;
    total_tokens?: unknown;
  }>;
}>;

export type OpenAiCompatibleEmbeddingResponse = Readonly<{
  data?: readonly Readonly<{
    index?: unknown;
    embedding?: unknown;
  }>[];
  usage?: Readonly<Record<string, unknown>>;
}>;

export type OpenAiCompatibleFetch = (input: string, init?: RequestInit) => Promise<Response>;

export type OpenAiCompatibleTransportConfig = Readonly<{
  baseUrl: string;
  credential: string;
  timeoutMs: number;
  fetcher?: OpenAiCompatibleFetch;
}>;

type ProviderRequestContext = Readonly<{
  operation: ReportAssistantProviderOperation;
  signal?: AbortSignal | undefined;
}>;

export class OpenAiCompatibleProtocolError extends Error {
  constructor(
    message: string,
    readonly reason?: "usage",
  ) {
    super(message);
    this.name = "OpenAiCompatibleProtocolError";
  }
}

const validateConfig = (config: OpenAiCompatibleTransportConfig): void => {
  if (config.baseUrl.trim().length === 0) {
    throw new Error("OpenAI-compatible base URL must be non-empty");
  }
  if (config.credential.trim().length === 0) {
    throw new Error("OpenAI-compatible credential must be non-empty");
  }
  if (!Number.isInteger(config.timeoutMs) || config.timeoutMs < 1) {
    throw new Error("OpenAI-compatible timeout must be positive");
  }
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const boundedErrorCode = (value: unknown): string | null =>
  typeof value === "string" && value.length > 0
    ? value.slice(0, MAX_PROVIDER_ERROR_CODE_LENGTH)
    : null;

const safeErrorCode = (value: unknown): string => {
  if (!isRecord(value)) return "provider_http_error";
  const error = value.error;
  if (!isRecord(error)) return "provider_http_error";
  const metadata = error.metadata;
  const typedCode = isRecord(metadata)
    ? (boundedErrorCode(metadata.provider_code) ?? boundedErrorCode(metadata.error_type))
    : null;
  return (
    typedCode ??
    boundedErrorCode(error.code) ??
    (typeof error.code === "number" && Number.isInteger(error.code)
      ? `provider_http_${error.code}`
      : "provider_http_error")
  );
};

const retryableStatus = (status: number): boolean =>
  status === RATE_LIMIT_STATUS || status >= RETRYABLE_STATUS_MIN;

const retryAfterMilliseconds = (response: Response): number | undefined => {
  if (response.status !== RATE_LIMIT_STATUS) return undefined;
  const seconds = Number.parseFloat(response.headers.get("retry-after") ?? "");
  const milliseconds = seconds * MILLISECONDS_PER_SECOND;
  return Number.isFinite(milliseconds) && milliseconds >= 0 ? milliseconds : undefined;
};

const assertResponse = async (
  response: Response,
  operation: ReportAssistantProviderOperation,
): Promise<unknown> => {
  const body = await readProviderResponseBody(response).catch((error: unknown) => {
    if (!(error instanceof ProviderResponseTooLargeError)) throw error;
    throw new ReportAssistantProviderError(operation, error, {
      statusCode: response.status,
      retryable: false,
      providerCode: "provider_response_too_large",
      retryAfterMs: retryAfterMilliseconds(response),
    });
  });
  if (!response.ok) {
    const errorCode = safeErrorCode(body);
    throw new ReportAssistantProviderError(operation, new Error(errorCode), {
      statusCode: response.status,
      retryable: retryableStatus(response.status),
      providerCode: errorCode,
      retryAfterMs: retryAfterMilliseconds(response),
    });
  }
  return body;
};

interface ProviderPayload {
  readonly path: string;
  readonly body: unknown;
}

const providerUrl = (baseUrl: string, path: string): string =>
  `${baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl}/${path}`;

const providerPost = (
  config: OpenAiCompatibleTransportConfig,
  body: unknown,
  signal: AbortSignal | undefined,
): RequestInit => {
  const timeoutSignal = AbortSignal.timeout(config.timeoutMs);
  return {
    method: "POST",
    headers: {
      authorization: `Bearer ${config.credential}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
    redirect: "error",
    signal: signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal,
  };
};

const requestJsonOnce = async (
  config: OpenAiCompatibleTransportConfig,
  { path, body }: ProviderPayload,
  { operation, signal }: ProviderRequestContext,
): Promise<unknown> => {
  const fetcher = config.fetcher ?? fetch;
  try {
    signal?.throwIfAborted();
    const response = await fetcher(
      providerUrl(config.baseUrl, path),
      providerPost(config, body, signal),
    );
    return await assertResponse(response, operation);
  } catch (error) {
    signal?.throwIfAborted();
    if (error instanceof ReportAssistantProviderError) throw error;
    throw new ReportAssistantProviderError(operation, error, {
      statusCode: undefined,
      retryable: true,
    });
  }
};

const requestJson = (
  config: OpenAiCompatibleTransportConfig,
  payload: ProviderPayload,
  context: ProviderRequestContext,
): Promise<unknown> =>
  withTransientRetry(() => requestJsonOnce(config, payload, context), context.signal);

const chatToolFields = (request: OpenAiCompatibleChatRequest) => ({
  ...(request.tools ? { tools: request.tools } : {}),
  ...(request.toolChoice ? { tool_choice: request.toolChoice } : {}),
  ...(request.parallelToolCalls === undefined
    ? {}
    : { parallel_tool_calls: request.parallelToolCalls }),
});

const chatGenerationFields = (request: OpenAiCompatibleChatRequest) => ({
  ...(request.responseFormat ? { response_format: request.responseFormat } : {}),
  ...(request.reasoningEffort ? { reasoning_effort: request.reasoningEffort } : {}),
  ...(request.reasoning ? { reasoning: request.reasoning } : {}),
  ...(request.temperature === undefined ? {} : { temperature: request.temperature }),
});

const chatBody = (request: OpenAiCompatibleChatRequest) => ({
  model: request.model,
  max_tokens: request.maxTokens,
  messages: request.messages,
  ...chatToolFields(request),
  ...chatGenerationFields(request),
});

// A reasoning model can spend the whole budget thinking and return no
// content or tool call; classify it instead of failing later in parsing.
const rejectTruncatedResponse = (
  response: OpenAiCompatibleChatResponse,
  operation: ReportAssistantProviderOperation,
): void => {
  if (response.choices?.some((choice) => choice.finish_reason === "length")) {
    throw new ReportAssistantProviderError(operation, new Error(PROVIDER_RESPONSE_INCOMPLETE), {
      statusCode: undefined,
      retryable: false,
      providerCode: PROVIDER_RESPONSE_INCOMPLETE,
    });
  }
};

const asObject = (value: unknown, label: string): Record<string, unknown> => {
  if (!isRecord(value)) throw new OpenAiCompatibleProtocolError(`${label} is invalid`);
  return value;
};

export class OpenAiCompatibleTransport {
  constructor(private readonly config: OpenAiCompatibleTransportConfig) {
    validateConfig(config);
  }

  async chat(
    request: OpenAiCompatibleChatRequest,
    operation: ReportAssistantProviderOperation,
    signal?: AbortSignal,
  ): Promise<OpenAiCompatibleChatResponse> {
    const value = await requestJson(
      this.config,
      { path: "chat/completions", body: chatBody(request) },
      { operation, signal },
    );
    const response: OpenAiCompatibleChatResponse = asObject(value, "Provider chat response");
    rejectTruncatedResponse(response, operation);
    return response;
  }

  async embeddings(
    model: string,
    input: readonly string[],
    signal?: AbortSignal,
  ): Promise<OpenAiCompatibleEmbeddingResponse> {
    const value = await requestJson(
      this.config,
      { path: "embeddings", body: { model, input } },
      { operation: "embedding", signal },
    );
    return asObject(value, "Provider embedding response");
  }

  static usage(value: unknown): ReportAssistantTokenUsage {
    return normalizedUsage(
      value,
      () => new OpenAiCompatibleProtocolError("Provider usage is invalid", "usage"),
    );
  }
}
