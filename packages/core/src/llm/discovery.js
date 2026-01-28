import { getProviderEnvKey } from "./auth";
import { defaultModelForProvider, registerModels } from "./models";
function joinUrl(base, path) {
    const a = base.endsWith("/") ? base.slice(0, -1) : base;
    const b = path.startsWith("/") ? path : `/${path}`;
    return `${a}${b}`;
}
async function fetchOpenAICompatibleModelIds(opts) {
    // Prefer {baseUrl}/models when baseUrl already includes /v1.
    const modelsUrl = opts.baseUrl.endsWith("/v1") ? joinUrl(opts.baseUrl, "/models") : joinUrl(opts.baseUrl, "/v1/models");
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
    const json = (await res.json());
    const ids = (json.data ?? [])
        .map((x) => (typeof x.id === "string" ? x.id : ""))
        .filter(Boolean);
    return Array.from(new Set(ids)).sort();
}
function displayNameFromId(id) {
    // Keep it simple and stable; providers can override with curated names.
    return id;
}
function toDiscoveredModels(opts) {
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
        };
    });
}
/**
 * Discover models from OpenAI-compatible providers via GET /v1/models.
 *
 * This registers discovered models in-memory so they appear in /models and /model.
 */
export async function discoverAndRegisterModelsForProvider(provider, opts) {
    const envKey = getProviderEnvKey(provider);
    const apiKey = process.env[envKey];
    if (!apiKey)
        return { added: 0, totalDiscovered: 0 };
    // Only OpenAI-compatible providers are supported for discovery right now.
    const openAICompatibleProviders = ["glm", "openai", "copilot", "deepseek", "mistral", "groq"];
    if (!openAICompatibleProviders.includes(provider)) {
        return { added: 0, totalDiscovered: 0 };
    }
    const baseUrl = (() => {
        if (provider === "openai")
            return "https://api.openai.com/v1";
        // For everything else, use the provider's default model baseUrl.
        const m = defaultModelForProvider(provider);
        return m.baseUrl;
    })();
    if (!baseUrl)
        return { added: 0, totalDiscovered: 0 };
    // Ensure provider has at least one configured model
    void defaultModelForProvider(provider);
    const modelIds = await fetchOpenAICompatibleModelIds({ baseUrl, apiKey, signal: opts?.signal });
    const discovered = toDiscoveredModels({ provider, modelIds, baseUrl: provider === "openai" ? undefined : baseUrl, envKey });
    const idsToAdd = new Set(discovered.map((m) => m.id));
    const preExisting = new Set();
    const { listModels } = await import("./models");
    for (const m of listModels())
        preExisting.add(m.id);
    registerModels(discovered);
    let added = 0;
    for (const id of idsToAdd) {
        if (!preExisting.has(id))
            added++;
    }
    return { added, totalDiscovered: modelIds.length };
}
