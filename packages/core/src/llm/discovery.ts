import type { ModelInfo, ProviderName } from "./types";
import { getProviderEnvKey } from "./auth";
import { defaultModelForProvider, registerModels } from "./models";

type OpenAIModelsResponse = {
  data?: Array<{ id?: string }>;
};

function joinUrl(base: string, path: string): string {
  const a = base.endsWith("/") ? base.slice(0, -1) : base;
  const b = path.startsWith("/") ? path : `/${path}`;
  return `${a}${b}`;
}

async function fetchOpenAICompatibleModelIds(opts: {
  baseUrl: string;
  apiKey: string;
  signal?: AbortSignal;
}): Promise<string[]> {
  // Prefer {baseUrl}/models when baseUrl already includes a version segment
  // (e.g. /v1, /v4, /openai/v1). Some providers (GLM) use /v4-style paths.
  const isVersionedBase = /\/v\d+$/i.test(opts.baseUrl);
  const modelsUrl = joinUrl(opts.baseUrl, isVersionedBase ? "/models" : "/v1/models");

  const res = await fetch(modelsUrl, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${opts.apiKey}`,
      "Content-Type": "application/json",
    },
    signal: opts.signal,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Model discovery failed (${res.status}): ${text || res.statusText}`);
  }

  const json = (await res.json()) as OpenAIModelsResponse;
  const ids = (json.data ?? [])
    .map((x) => (typeof x.id === "string" ? x.id : ""))
    .filter(Boolean);

  return Array.from(new Set(ids)).sort();
}

function displayNameFromId(id: string): string {
  // Keep it simple and stable; providers can override with curated names.
  return id;
}

type ModelsDevProvider = {
  models?: Record<
    string,
    {
      id: string;
      name?: string;
      tool_call?: boolean;
      limit?: { context?: number; output?: number };
    }
  >;
};

async function fetchCopilotModelsFromModelsDev(opts?: { signal?: AbortSignal }): Promise<ModelInfo[]> {
  // models.dev is a centralized registry we use to populate Copilot models before login.
  // It can include models that a given user/org can't actually use; after login we prefer
  // live discovery from Copilot's own /v1/models endpoint (see copilot branch below).
  const res = await fetch("https://models.dev/api.json", {
    method: "GET",
    headers: { "User-Agent": "Cove/1.0" },
    signal: opts?.signal,
  });

  if (!res.ok) {
    throw new Error(`models.dev fetch failed (${res.status})`);
  }

  const data = (await res.json()) as Record<string, ModelsDevProvider>;
  const copilotProvider = data["github-copilot"];
  const models = copilotProvider?.models ? Object.values(copilotProvider.models) : [];

  return models.map((m) => ({
    id: `copilot/${m.id}`,
    provider: "copilot" as ProviderName,
    api: "openai_chat_completions" as const,
    displayName: m.name || m.id,
    description: "GitHub Copilot model",
    baseUrl: "https://api.githubcopilot.com",
    envKey: "COPILOT_TOKEN",
    contextWindow: m.limit?.context ?? 128000,
    supportsTools: m.tool_call ?? true,
  }));
}

/**
 * Register Copilot models upfront (call at startup).
 * This makes them visible in /models menu before login.
 */
export async function registerCopilotModels(opts?: { signal?: AbortSignal }): Promise<void> {
  // Best-effort pre-login model list for the TUI dropdown.
  // This should not require COPILOT_TOKEN.
  try {
    const discovered = await fetchCopilotModelsFromModelsDev({ signal: opts?.signal });
    registerModels(discovered);
  } catch {
    // Silent: Copilot models are best-effort; other providers still work.
  }
}

/**
 * All known provider names (for /connect menu).
 */
export const ALL_PROVIDERS: ProviderName[] = [
  "glm",
  "openai",
  "anthropic",
  "google",
  "copilot",
  "deepseek",
  "mistral",
  "groq",
];

function toDiscoveredModels(opts: {
  provider: ProviderName;
  modelIds: string[];
  baseUrl?: string;
  envKey: string;
}): ModelInfo[] {
  return opts.modelIds.map((modelId) => {
    const id = `${opts.provider}/${modelId}`;
    return {
      id,
      provider: opts.provider,
      api: "openai_chat_completions",
      displayName: displayNameFromId(modelId),
      description: "Discovered from provider",
      ...(opts.baseUrl ? { baseUrl: opts.baseUrl } : {}),
      envKey: opts.envKey,
      // Unknown at discovery time; keep tests happy and provide a reasonable default.
      contextWindow: 128000,
      supportsTools: true,
    } satisfies ModelInfo;
  });
}

/**
 * Discover models from OpenAI-compatible providers via GET /v1/models.
 *
 * This registers discovered models in-memory so they appear in /models and /model.
 */
export async function discoverAndRegisterModelsForProvider(
  provider: ProviderName,
  opts?: { signal?: AbortSignal }
): Promise<{ added: number; totalDiscovered: number }> {
  const envKey = getProviderEnvKey(provider);
  const apiKey = process.env[envKey];

  if (provider === "copilot") {
    // Prefer live discovery when logged in (user/org-specific entitlements).
    // This prevents listing models that will error at runtime with "model not supported".
    if (apiKey) {
      try {
        const modelIds = await fetchOpenAICompatibleModelIds({
          baseUrl: "https://api.githubcopilot.com",
          apiKey,
          signal: opts?.signal,
        });

        const discovered = toDiscoveredModels({
          provider,
          modelIds,
          baseUrl: "https://api.githubcopilot.com",
          envKey,
        });

        const preExisting = new Set<string>();
        const { listModels } = await import("./models");
        for (const m of listModels()) preExisting.add(m.id);

        registerModels(discovered);

        let added = 0;
        for (const m of discovered) {
          if (!preExisting.has(m.id)) added++;
        }

        return { added, totalDiscovered: discovered.length };
      } catch {
        // fall through to models.dev
      }
    }

    // Fallback (and pre-login list): models.dev
    try {
      const discovered = await fetchCopilotModelsFromModelsDev({ signal: opts?.signal });

      const preExisting = new Set<string>();
      const { listModels } = await import("./models");
      for (const m of listModels()) preExisting.add(m.id);

      registerModels(discovered);

      let added = 0;
      for (const m of discovered) {
        if (!preExisting.has(m.id)) added++;
      }

      return { added, totalDiscovered: discovered.length };
    } catch {
      return { added: 0, totalDiscovered: 0 };
    }
  }

  if (!apiKey) return { added: 0, totalDiscovered: 0 };

  // Only OpenAI-compatible providers are supported for discovery right now.
  const openAICompatibleProviders: ProviderName[] = ["glm", "openai", "deepseek", "mistral", "groq"];
  if (!openAICompatibleProviders.includes(provider)) {
    return { added: 0, totalDiscovered: 0 };
  }

  const baseUrl = (() => {
    if (provider === "openai") return "https://api.openai.com/v1";
    // For everything else, use the provider's default model baseUrl.
    const m = defaultModelForProvider(provider);
    return m.baseUrl;
  })();

  if (!baseUrl) return { added: 0, totalDiscovered: 0 };

  // Ensure provider has at least one configured model
  void defaultModelForProvider(provider);

  const modelIds = await fetchOpenAICompatibleModelIds({ baseUrl, apiKey, signal: opts?.signal });
  const discovered = toDiscoveredModels({ provider, modelIds, baseUrl: provider === "openai" ? undefined : baseUrl, envKey });

  const idsToAdd = new Set(discovered.map((m) => m.id));

  const preExisting = new Set<string>();
  const { listModels } = await import("./models");
  for (const m of listModels()) preExisting.add(m.id);

  registerModels(discovered);

  let added = 0;
  for (const id of idsToAdd) {
    if (!preExisting.has(id)) added++;
  }

  return { added, totalDiscovered: modelIds.length };
}
