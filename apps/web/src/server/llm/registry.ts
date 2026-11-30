import { isAllowedModel } from "./prompt";

export type ModelProvider = "gemini" | "openai-compatible";

/** Environment bag accepted by the resolver; tests pass plain objects. */
export type Env = Record<string, string | undefined>;

export const AGENT_IDS = [
  "assistant",
  "extractor",
  "verifier",
  "summarizer",
  "assigner",
  "digest",
] as const;

export type AgentId = (typeof AGENT_IDS)[number];

export interface AgentDefinition {
  id: AgentId;
  label: string;
  description: string;
  /** Legacy single-agent override, checked before the AGENT_MODEL_* name. */
  legacyEnv?: string;
  modelEnv: string;
  defaultModel: string;
}

export const DEFAULT_GEMINI_MODEL = "gemini-flash-latest";

/**
 * Every agent that can call a model. Only the assistant resolves a provider at
 * runtime today; the rest are routed through the same registry so adding a
 * call site never introduces a second, divergent model policy.
 */
export const AGENT_CATALOG: Record<AgentId, AgentDefinition> = {
  assistant: {
    id: "assistant",
    label: "Grounded Q&A",
    description: "Answers register questions from retrieved passages; citations are verified.",
    legacyEnv: "ASSISTANT_MODEL",
    modelEnv: "AGENT_MODEL_ASSISTANT",
    defaultModel: DEFAULT_GEMINI_MODEL,
  },
  extractor: {
    id: "extractor",
    label: "Extraction",
    description: "Drafts clause and obligation JSON from a circular's pages.",
    modelEnv: "AGENT_MODEL_EXTRACTOR",
    defaultModel: DEFAULT_GEMINI_MODEL,
  },
  verifier: {
    id: "verifier",
    label: "Verification",
    description: "Checks drafted quotes against the stored source before anything publishes.",
    modelEnv: "AGENT_MODEL_VERIFIER",
    defaultModel: DEFAULT_GEMINI_MODEL,
  },
  summarizer: {
    id: "summarizer",
    label: "Circular brief",
    description: "Writes a short, cited brief for a circular or finding.",
    modelEnv: "AGENT_MODEL_SUMMARIZER",
    defaultModel: DEFAULT_GEMINI_MODEL,
  },
  assigner: {
    id: "assigner",
    label: "Task allocation",
    description: "Explains a deterministic task allocation; never changes the assignment itself.",
    modelEnv: "AGENT_MODEL_ASSIGNER",
    defaultModel: DEFAULT_GEMINI_MODEL,
  },
  digest: {
    id: "digest",
    label: "Email digest",
    description: "Turns counts and status into the plain-language weekly digest.",
    modelEnv: "AGENT_MODEL_DIGEST",
    defaultModel: DEFAULT_GEMINI_MODEL,
  },
};

export interface ResolvedAgentModel {
  agent: AgentId;
  label: string;
  provider: ModelProvider;
  model: string;
  configured: boolean;
  source: "route" | "env" | "default";
  reason: string | null;
}

export interface AgentRouteTable {
  routes: Partial<Record<AgentId, string>>;
  invalid: boolean;
}

const MODEL_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,119}$/;

function read(env: Env, key: string): string | undefined {
  const value = env[key]?.trim();
  return value && value.length > 0 ? value : undefined;
}

export function isSafeModelId(value: string): boolean {
  return MODEL_PATTERN.test(value);
}

export function openAiCompatibleConfigured(env: Env = process.env): boolean {
  return Boolean(
    read(env, "OPENAI_COMPATIBLE_BASE_URL") &&
    read(env, "OPENAI_COMPATIBLE_API_KEY") &&
    read(env, "OPENAI_COMPATIBLE_MODEL"),
  );
}

export function geminiConfigured(env: Env = process.env): boolean {
  return Boolean(read(env, "GEMINI_API_KEY"));
}

/** Parses LLM_AGENT_ROUTES JSON. Invalid JSON disables routing, not the app. */
export function readAgentRoutes(env: Env = process.env): AgentRouteTable {
  const raw = read(env, "LLM_AGENT_ROUTES");
  if (!raw) {
    return { routes: {}, invalid: false };
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { routes: {}, invalid: true };
    }
    const routes: Partial<Record<AgentId, string>> = {};
    for (const agent of AGENT_IDS) {
      const value = (parsed as Record<string, unknown>)[agent];
      if (typeof value === "string" && value.trim().length > 0 && isSafeModelId(value.trim())) {
        routes[agent] = value.trim();
      }
    }
    return { routes, invalid: false };
  } catch {
    return { routes: {}, invalid: true };
  }
}

/** A model id maps to Gemini only if it is on the allowlist. */
export function resolveModelProvider(model: string, env: Env = process.env): ModelProvider | null {
  if (!isSafeModelId(model)) {
    return null;
  }
  if (isAllowedModel(model)) {
    return "gemini";
  }
  const compatibleModel = read(env, "OPENAI_COMPATIBLE_MODEL");
  if (compatibleModel === model && openAiCompatibleConfigured(env)) {
    return "openai-compatible";
  }
  return null;
}

function configuredValue(
  value: string,
  env: Env,
): { provider: ModelProvider; model: string } | null {
  const provider = resolveModelProvider(value, env);
  if (!provider) {
    return null;
  }
  return { provider, model: value };
}

/**
 * Resolves the model for one agent. Precedence: LLM_AGENT_ROUTES, then the
 * agent-specific env, then the legacy assistant env, then the default.
 * An unknown or disallowed value falls back to the default Gemini model with a
 * reason instead of throwing at request time.
 */
export function resolveAgentModel(agent: AgentId, env: Env = process.env): ResolvedAgentModel {
  const definition = AGENT_CATALOG[agent];
  const routes = readAgentRoutes(env);
  const route = routes.routes[agent];
  const envValue =
    read(env, definition.modelEnv) ??
    (definition.legacyEnv ? read(env, definition.legacyEnv) : undefined);

  const base = {
    agent,
    label: definition.label,
  };

  const candidate = route ?? envValue;
  if (candidate) {
    const resolved = configuredValue(candidate, env);
    if (resolved) {
      return {
        ...base,
        provider: resolved.provider,
        model: resolved.model,
        configured: true,
        source: route ? "route" : "env",
        reason: null,
      };
    }
  }

  const fallbackProvider = geminiConfigured(env) ? "gemini" : null;
  return {
    ...base,
    provider: fallbackProvider ?? "gemini",
    model: definition.defaultModel,
    configured: fallbackProvider !== null,
    source: "default",
    reason:
      candidate && !fallbackProvider
        ? "Configured model is not allowlisted and no Gemini key is set."
        : candidate
          ? "Configured model is not allowlisted; using the default Gemini model."
          : null,
  };
}

export function describeAgentModels(env: Env = process.env): ResolvedAgentModel[] {
  return AGENT_IDS.map((agent) => resolveAgentModel(agent, env));
}

export function providerLabel(provider: ModelProvider): string {
  return provider === "gemini" ? "Google Gemini" : "OpenAI-compatible gateway";
}
