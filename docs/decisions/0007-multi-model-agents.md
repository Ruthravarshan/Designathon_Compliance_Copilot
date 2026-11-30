# ADR 0007: Multi-agent model routing behind one verified pipeline

- Status: Accepted
- Date: 2026-11-30
- Deciders: Owner, backend lane

## Context

The product now has several distinct model jobs: grounded Q&A, circular extraction, verification,
cited summaries, task-allocation explanations, and email digests. Before this decision the assistant
read `ASSISTANT_MODEL` directly and every other job had no advertised model. That couples the product
to one provider and makes the model policy invisible to the evaluator. The owner runs Gemini today but
wants the ability to route a job to another provider without rewriting the pipeline.

## Decision

1. **One registry, many agents.** `src/server/llm/registry.ts` defines six agent ids
   (`assistant`, `extractor`, `verifier`, `summarizer`, `assigner`, `digest`). Each resolves a model
   from `LLM_AGENT_ROUTES`, then `AGENT_MODEL_<AGENT>`, then the legacy `ASSISTANT_MODEL`, then a
   default. Resolution never throws at request time: an unknown value falls back to the default with
   a human-readable reason.
2. **Two providers, one contract.** Gemini remains the native provider. An optional
   OpenAI-compatible adapter (`src/server/llm/openai-compatible.ts`) speaks the chat-completions
   shape used by OpenAI, Azure OpenAI, Groq, OpenRouter, vLLM, and similar gateways. The provider is
   inferred from the model id: a Gemini allowlist id maps to Gemini; the exact
   `OPENAI_COMPATIBLE_MODEL` id maps to the gateway when its base URL and key are present.
3. **The verification gate does not move.** Whichever provider drafts an answer, the JSON is
   schema-checked and every quote is verified as an exact substring of the stored source before a
   citation is shown. A gateway answer is rejected exactly like a Gemini answer.
4. **Gemini stays the shipped default.** The hosted build sets `GEMINI_API_KEY` only. The gateway
   path is configuration, not a dependency; no new package is installed.
5. **The routing is visible.** `/app/architecture` lists each agent, its resolved model, provider,
   and readiness, so a judge can see the model policy without reading env.

## Consequences

Positive:

- Adding a model job does not introduce a second allowlist or a second prompt policy.
- A provider outage can be handled per agent without a redeploy of code.
- The evaluator can verify which model answered a question (`model` is stored on the answer and in
  the chat history).

Negative:

- A gateway deployment must set three variables and keep the model id in sync with
  `OPENAI_COMPATIBLE_MODEL`; a mismatch falls back to Gemini rather than failing loudly.
- Token accounting differs by provider; both adapters normalise to prompt/completion counts.

## Alternatives considered

- **Hard-code one provider.** Rejected: the owner asked for multi-model support even though Gemini is
  the current runtime.
- **A provider SDK per vendor.** Rejected: adds dependencies and key-handling surface for no gain over
  the OpenAI-compatible shape.
- **Route at the UI.** Rejected: the client must not choose or see provider credentials; routing is a
  server policy.

## Follow-up

- Add an AI-assisted circular brief and finding explanation on this registry, each with the same
  verbatim-citation check.
- Revisit cost/latency per agent once the hosted build has real traffic.
