import { z } from "zod";

const DEFAULT_TIMEOUT_MS = 15_000;
const DEFAULT_MAX_ATTEMPTS = 2;
const DEFAULT_MAX_OUTPUT_TOKENS = 1_024;
const MAX_RETRY_AFTER_MS = 10_000;

const responseSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string().nullable().optional(),
        }),
      }),
    )
    .min(1),
  usage: z
    .object({
      prompt_tokens: z.number().int().nonnegative().optional(),
      completion_tokens: z.number().int().nonnegative().optional(),
    })
    .optional(),
});

export class CompatibleGenerationError extends Error {
  readonly code: "NOT_CONFIGURED" | "GENERATION_FAILED";

  constructor(code: "NOT_CONFIGURED" | "GENERATION_FAILED", message: string) {
    super(message);
    this.name = "CompatibleGenerationError";
    this.code = code;
  }
}

export interface CompatibleGenerationInput {
  model: string;
  systemInstruction: string;
  prompt: string;
}

export interface CompatibleGenerationResult {
  text: string;
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
}

export interface CompatibleGenerationOptions {
  baseUrl?: string;
  apiKey?: string;
  fetch?: typeof globalThis.fetch;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  maxAttempts?: number;
  timeoutMs?: number;
  maxOutputTokens?: number;
}

function baseUrlFrom(value: string | undefined): string | null {
  const raw = value?.trim();
  if (!raw) {
    return null;
  }
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || url.protocol === "http:" ? raw.replace(/\/+$/, "") : null;
  } catch {
    return null;
  }
}

function retryDelayMs(header: string | null, attempt: number): number {
  const backoff = Math.min(MAX_RETRY_AFTER_MS, 400 * 2 ** attempt);
  if (!header) {
    return backoff;
  }
  const seconds = Number.parseInt(header.trim(), 10);
  return Number.isFinite(seconds) && seconds >= 0
    ? Math.min(MAX_RETRY_AFTER_MS, seconds * 1_000)
    : backoff;
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

/**
 * Calls any OpenAI-compatible chat-completions endpoint and returns the raw
 * JSON text. The caller owns schema validation: this module never trusts the
 * provider's output. No key or provider body appears in an error.
 */
export async function generateJsonWithCompatibleGateway(
  input: CompatibleGenerationInput,
  options: CompatibleGenerationOptions = {},
): Promise<CompatibleGenerationResult> {
  const baseUrl = baseUrlFrom(options.baseUrl ?? process.env.OPENAI_COMPATIBLE_BASE_URL);
  const key = z
    .string()
    .trim()
    .min(1)
    .safeParse(options.apiKey ?? process.env.OPENAI_COMPATIBLE_API_KEY);
  if (!baseUrl || !key.success) {
    throw new CompatibleGenerationError("NOT_CONFIGURED", "The model gateway is not configured.");
  }

  const httpFetch = options.fetch ?? globalThis.fetch;
  const now = options.now ?? Date.now;
  const sleep =
    options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const maxAttempts = options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const url = `${baseUrl}/chat/completions`;
  const body = JSON.stringify({
    model: input.model,
    messages: [
      { role: "system", content: input.systemInstruction },
      { role: "user", content: input.prompt },
    ],
    temperature: 0.2,
    max_tokens: options.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS,
    response_format: { type: "json_object" },
    stream: false,
  });

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const startedAt = now();
    try {
      const response = await httpFetch(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${key.data}`,
        },
        body,
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
      });

      if (!response.ok) {
        if (isRetryableStatus(response.status) && attempt < maxAttempts - 1) {
          await sleep(retryDelayMs(response.headers.get("retry-after"), attempt));
          continue;
        }
        throw new CompatibleGenerationError(
          "GENERATION_FAILED",
          "The model gateway could not generate an answer.",
        );
      }

      const parsed = responseSchema.safeParse(await response.json());
      if (!parsed.success) {
        throw new CompatibleGenerationError(
          "GENERATION_FAILED",
          "The model gateway returned an unexpected payload.",
        );
      }
      const text = parsed.data.choices[0]?.message.content ?? "";
      if (!text.trim()) {
        throw new CompatibleGenerationError(
          "GENERATION_FAILED",
          "The model gateway returned an empty answer.",
        );
      }

      return {
        text,
        promptTokens: parsed.data.usage?.prompt_tokens ?? 0,
        completionTokens: parsed.data.usage?.completion_tokens ?? 0,
        latencyMs: Math.max(0, now() - startedAt),
      };
    } catch (error) {
      if (error instanceof CompatibleGenerationError) {
        throw error;
      }
      if (attempt < maxAttempts - 1) {
        await sleep(retryDelayMs(null, attempt));
        continue;
      }
      throw new CompatibleGenerationError(
        "GENERATION_FAILED",
        "The model gateway could not generate an answer.",
      );
    }
  }

  throw new CompatibleGenerationError(
    "GENERATION_FAILED",
    "The model gateway could not generate an answer.",
  );
}
