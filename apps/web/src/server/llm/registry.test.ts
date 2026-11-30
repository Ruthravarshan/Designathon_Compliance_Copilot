import { describe, expect, it } from "vitest";
import {
  describeAgentModels,
  isSafeModelId,
  openAiCompatibleConfigured,
  providerLabel,
  readAgentRoutes,
  resolveAgentModel,
  resolveModelProvider,
} from "./registry";

const geminiOnly: Record<string, string> = { GEMINI_API_KEY: "test-key" };
const gateway: Record<string, string> = {
  OPENAI_COMPATIBLE_BASE_URL: "https://gateway.example.com/v1",
  OPENAI_COMPATIBLE_API_KEY: "gateway-key",
  OPENAI_COMPATIBLE_MODEL: "gpt-test-mini",
};

describe("resolveAgentModel", () => {
  it("uses the default Gemini model when nothing is configured beyond the key", () => {
    const resolved = resolveAgentModel("assistant", geminiOnly);
    expect(resolved).toMatchObject({
      agent: "assistant",
      provider: "gemini",
      model: "gemini-flash-latest",
      configured: true,
      source: "default",
    });
  });

  it("honours the legacy assistant env when it is allowlisted", () => {
    const resolved = resolveAgentModel("assistant", {
      ...geminiOnly,
      ASSISTANT_MODEL: "gemini-3.5-flash",
    });
    expect(resolved).toMatchObject({
      provider: "gemini",
      model: "gemini-3.5-flash",
      source: "env",
    });
  });

  it("lets LLM_AGENT_ROUTES win over the agent env", () => {
    const resolved = resolveAgentModel("assistant", {
      ...geminiOnly,
      ASSISTANT_MODEL: "gemini-3.5-flash",
      LLM_AGENT_ROUTES: JSON.stringify({ assistant: "gemini-flash-lite-latest" }),
    });
    expect(resolved).toMatchObject({
      model: "gemini-flash-lite-latest",
      source: "route",
    });
  });

  it("routes to an OpenAI-compatible gateway when the model matches its configured id", () => {
    const resolved = resolveAgentModel("assistant", {
      ...geminiOnly,
      ...gateway,
      AGENT_MODEL_ASSISTANT: "gpt-test-mini",
    });
    expect(resolved).toMatchObject({
      provider: "openai-compatible",
      model: "gpt-test-mini",
      configured: true,
      source: "env",
    });
  });

  it("falls back to Gemini when a gateway model is chosen without gateway credentials", () => {
    const resolved = resolveAgentModel("assistant", {
      ...geminiOnly,
      OPENAI_COMPATIBLE_MODEL: "gpt-test-mini",
      AGENT_MODEL_ASSISTANT: "gpt-test-mini",
    });
    expect(resolved).toMatchObject({
      provider: "gemini",
      model: "gemini-flash-latest",
      source: "default",
    });
    expect(resolved.reason).toContain("not allowlisted");
  });

  it("refuses unsafe model ids and explains the fallback", () => {
    const resolved = resolveAgentModel("assistant", {
      ...geminiOnly,
      ASSISTANT_MODEL: "../../etc/passwd",
    });
    expect(resolved.model).toBe("gemini-flash-latest");
    expect(resolved.reason).toContain("not allowlisted");
  });

  it("reports unconfigured when no provider is available", () => {
    const resolved = resolveAgentModel("assistant", {});
    expect(resolved.configured).toBe(false);
    expect(resolved.provider).toBe("gemini");
  });

  it("resolves every catalogued agent", () => {
    const described = describeAgentModels(geminiOnly);
    expect(described).toHaveLength(6);
    expect(described.map((entry) => entry.agent)).toContain("summarizer");
  });
});

describe("resolveModelProvider", () => {
  it("maps allowlisted Gemini ids to Gemini", () => {
    expect(resolveModelProvider("gemini-flash-latest", geminiOnly)).toBe("gemini");
  });

  it("returns null for unknown ids and unsafe strings", () => {
    expect(resolveModelProvider("not-a-model", geminiOnly)).toBeNull();
    expect(resolveModelProvider("bad model id", geminiOnly)).toBeNull();
  });

  it("maps the exact gateway model only when the gateway is complete", () => {
    expect(resolveModelProvider("gpt-test-mini", gateway)).toBe("openai-compatible");
    expect(
      resolveModelProvider("gpt-test-mini", { ...gateway, OPENAI_COMPATIBLE_API_KEY: "" }),
    ).toBeNull();
  });
});

describe("configuration helpers", () => {
  it("parses a valid route table and flags invalid JSON", () => {
    expect(
      readAgentRoutes({ LLM_AGENT_ROUTES: JSON.stringify({ digest: "gemini-3.8-flash" }) }),
    ).toEqual({
      routes: { digest: "gemini-3.8-flash" },
      invalid: false,
    });
    expect(readAgentRoutes({ LLM_AGENT_ROUTES: "{" }).invalid).toBe(true);
    expect(readAgentRoutes({ LLM_AGENT_ROUTES: "[]" }).invalid).toBe(true);
  });

  it("rejects unsafe route values without failing the table", () => {
    const table = readAgentRoutes({
      LLM_AGENT_ROUTES: JSON.stringify({ digest: "bad model", assistant: "gemini-flash-latest" }),
    });
    expect(table.routes).toEqual({ assistant: "gemini-flash-latest" });
  });

  it("detects a complete gateway and labels providers", () => {
    expect(openAiCompatibleConfigured(gateway)).toBe(true);
    expect(openAiCompatibleConfigured({ OPENAI_COMPATIBLE_BASE_URL: "https://x" })).toBe(false);
    expect(providerLabel("gemini")).toBe("Google Gemini");
    expect(providerLabel("openai-compatible")).toContain("OpenAI");
    expect(isSafeModelId("gemini-flash-latest")).toBe(true);
    expect(isSafeModelId(" spaced")).toBe(false);
  });
});
