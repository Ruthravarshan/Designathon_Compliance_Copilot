import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CompatibleGenerationError,
  generateJsonWithCompatibleGateway,
  type CompatibleGenerationOptions,
} from "./openai-compatible";

function response(body: string, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(body, { status, headers });
}

function payload(text: string): string {
  return JSON.stringify({
    choices: [{ message: { content: text } }],
    usage: { prompt_tokens: 11, completion_tokens: 22 },
  });
}

const options = (
  overrides: Partial<CompatibleGenerationOptions> = {},
): CompatibleGenerationOptions => ({
  baseUrl: "https://gateway.example.com/v1/",
  apiKey: "test-key",
  now: () => 1_000,
  sleep: async () => undefined,
  ...overrides,
});

describe("OpenAI-compatible adapter", () => {
  beforeEach(() => {
    vi.stubEnv("OPENAI_COMPATIBLE_BASE_URL", "");
    vi.stubEnv("OPENAI_COMPATIBLE_API_KEY", "");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("fails closed without a base URL or key", async () => {
    await expect(
      generateJsonWithCompatibleGateway(
        { model: "gpt-test", systemInstruction: "s", prompt: "p" },
        options({ baseUrl: undefined, apiKey: undefined }),
      ),
    ).rejects.toMatchObject({ code: "NOT_CONFIGURED" });

    await expect(
      generateJsonWithCompatibleGateway(
        { model: "gpt-test", systemInstruction: "s", prompt: "p" },
        options({ baseUrl: "ftp://example.com", apiKey: "k" }),
      ),
    ).rejects.toMatchObject({ code: "NOT_CONFIGURED" });
  });

  it("sends a bounded JSON request and returns safe metadata", async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fetchMock = async (url: string, init: RequestInit): Promise<Response> => {
      calls.push({ url, init });
      return response(payload('{"ok":true}'));
    };

    const result = await generateJsonWithCompatibleGateway(
      { model: "gpt-test", systemInstruction: "system rules", prompt: "question" },
      options({ fetch: fetchMock as typeof fetch, maxOutputTokens: 321 }),
    );

    expect(calls[0]?.url).toBe("https://gateway.example.com/v1/chat/completions");
    const init = calls[0]?.init;
    expect(init?.headers).toMatchObject({ authorization: "Bearer test-key" });
    const sent = JSON.parse(String(init?.body)) as Record<string, unknown>;
    expect(sent).toMatchObject({
      model: "gpt-test",
      temperature: 0.2,
      max_tokens: 321,
      response_format: { type: "json_object" },
      stream: false,
    });
    expect(sent.messages).toEqual([
      { role: "system", content: "system rules" },
      { role: "user", content: "question" },
    ]);
    expect(result).toMatchObject({
      text: '{"ok":true}',
      promptTokens: 11,
      completionTokens: 22,
      latencyMs: 0,
    });
  });

  it("retries a 429 then succeeds", async () => {
    let attempts = 0;
    const fetchMock = async (): Promise<Response> => {
      attempts += 1;
      return attempts === 1
        ? response("slow down", 429, { "retry-after": "0" })
        : response(payload('{"ok":true}'));
    };

    const result = await generateJsonWithCompatibleGateway(
      { model: "gpt-test", systemInstruction: "s", prompt: "p" },
      options({ fetch: fetchMock as typeof fetch }),
    );
    expect(attempts).toBe(2);
    expect(result.text).toBe('{"ok":true}');
  });

  it("maps provider and payload failures to one safe error", async () => {
    const failure = async (): Promise<Response> => response("provider detail", 400);
    await expect(
      generateJsonWithCompatibleGateway(
        { model: "gpt-test", systemInstruction: "s", prompt: "p" },
        options({ fetch: failure as typeof fetch }),
      ),
    ).rejects.toBeInstanceOf(CompatibleGenerationError);

    const badJson = async (): Promise<Response> => response(JSON.stringify({ choices: [] }));
    await expect(
      generateJsonWithCompatibleGateway(
        { model: "gpt-test", systemInstruction: "s", prompt: "p" },
        options({ fetch: badJson as typeof fetch }),
      ),
    ).rejects.toMatchObject({ code: "GENERATION_FAILED" });

    const empty = async (): Promise<Response> => response(payload("   "));
    await expect(
      generateJsonWithCompatibleGateway(
        { model: "gpt-test", systemInstruction: "s", prompt: "p" },
        options({ fetch: empty as typeof fetch }),
      ),
    ).rejects.toMatchObject({ code: "GENERATION_FAILED" });
  });

  it("retries a thrown network error once and then fails", async () => {
    let attempts = 0;
    const fetchMock = async (): Promise<Response> => {
      attempts += 1;
      throw new Error("socket hang up");
    };
    await expect(
      generateJsonWithCompatibleGateway(
        { model: "gpt-test", systemInstruction: "s", prompt: "p" },
        options({ fetch: fetchMock as typeof fetch }),
      ),
    ).rejects.toMatchObject({ code: "GENERATION_FAILED" });
    expect(attempts).toBe(2);
  });
});
