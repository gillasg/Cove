export const MODELS = [
    // GLM Coding Plan Models
    // These work with the GLM Coding Plan subscription (https://z.ai/subscribe)
    // Endpoint: https://open.bigmodel.cn/api/coding/paas/v4
    {
        id: "glm/glm-4.7",
        provider: "glm",
        api: "openai_chat_completions",
        displayName: "GLM 4.7",
        description: "Flagship model, 200K context",
        isDefault: true,
        baseUrl: "https://open.bigmodel.cn/api/coding/paas/v4",
        envKey: "GLM_API_KEY",
        contextWindow: 200000,
        supportsTools: true,
        supportsThinking: true,
    },
    {
        id: "glm/glm-4.5-air",
        provider: "glm",
        api: "openai_chat_completions",
        displayName: "GLM 4.5 Air",
        description: "Fast model (Haiku equivalent), 131K context",
        baseUrl: "https://open.bigmodel.cn/api/coding/paas/v4",
        envKey: "GLM_API_KEY",
        contextWindow: 131000,
        supportsTools: true,
    },
    {
        id: "glm/glm-4.5",
        provider: "glm",
        api: "openai_chat_completions",
        displayName: "GLM 4.5",
        description: "Reasoning model with thinking, 131K context",
        baseUrl: "https://open.bigmodel.cn/api/coding/paas/v4",
        envKey: "GLM_API_KEY",
        contextWindow: 131000,
        supportsTools: true,
        supportsThinking: true,
    },
    // OpenAI
    {
        id: "openai/gpt-4o-mini",
        provider: "openai",
        api: "openai_chat_completions",
        displayName: "GPT-4o mini",
        envKey: "OPENAI_API_KEY",
        contextWindow: 128000,
        supportsTools: true,
    },
    {
        id: "openai/gpt-4o",
        provider: "openai",
        api: "openai_chat_completions",
        displayName: "GPT-4o",
        envKey: "OPENAI_API_KEY",
        contextWindow: 128000,
        supportsTools: true,
    },
    // Anthropic
    {
        id: "anthropic/claude-3-5-haiku-latest",
        provider: "anthropic",
        api: "anthropic_messages",
        displayName: "Claude 3.5 Haiku (latest)",
        envKey: "ANTHROPIC_API_KEY",
        contextWindow: 200000,
        supportsTools: true,
    },
    {
        id: "anthropic/claude-3-7-sonnet-latest",
        provider: "anthropic",
        api: "anthropic_messages",
        displayName: "Claude 3.7 Sonnet (latest)",
        envKey: "ANTHROPIC_API_KEY",
        contextWindow: 200000,
        supportsTools: true,
    },
    // Google (Gemini)
    {
        id: "google/gemini-3-flash-preview",
        provider: "google",
        api: "google_generative_ai",
        displayName: "Gemini 3 Flash (preview)",
        envKey: "GEMINI_API_KEY",
        contextWindow: 1000000,
        supportsTools: true,
        supportsThinking: true,
    },
    // GitHub Copilot (OpenAI-compatible)
    {
        id: "copilot/gpt-4o",
        provider: "copilot",
        api: "openai_chat_completions",
        displayName: "Copilot GPT-4o",
        description: "GitHub Copilot chat (requires device login)",
        baseUrl: "https://api.githubcopilot.com",
        envKey: "COPILOT_TOKEN",
        contextWindow: 128000,
        supportsTools: true,
    },
    // DeepSeek (OpenAI-compatible)
    {
        id: "deepseek/deepseek-chat",
        provider: "deepseek",
        api: "openai_chat_completions",
        displayName: "DeepSeek Chat",
        description: "DeepSeek chat (OpenAI-compatible)",
        baseUrl: "https://api.deepseek.com/v1",
        envKey: "DEEPSEEK_API_KEY",
        contextWindow: 128000,
        supportsTools: true,
    },
    // Mistral (OpenAI-compatible)
    {
        id: "mistral/mistral-large-latest",
        provider: "mistral",
        api: "openai_chat_completions",
        displayName: "Mistral Large (latest)",
        description: "Mistral chat (OpenAI-compatible)",
        baseUrl: "https://api.mistral.ai/v1",
        envKey: "MISTRAL_API_KEY",
        contextWindow: 128000,
        supportsTools: true,
    },
    // Groq (OpenAI-compatible)
    {
        id: "groq/llama-3.3-70b-versatile",
        provider: "groq",
        api: "openai_chat_completions",
        displayName: "Llama 3.3 70B (Groq)",
        description: "Groq chat (OpenAI-compatible)",
        baseUrl: "https://api.groq.com/openai/v1",
        envKey: "GROQ_API_KEY",
        contextWindow: 128000,
        supportsTools: true,
    },
];
/**
 * Register additional models at runtime (e.g. discovered from provider APIs).
 *
 * NOTE: This mutates the in-memory model registry only.
 */
export function registerModels(models) {
    for (const m of models) {
        if (!MODELS.some((x) => x.id === m.id)) {
            MODELS.push(m);
        }
    }
}
export function getDefaultModel() {
    const m = MODELS.find((x) => x.isDefault);
    if (!m)
        throw new Error("No default model configured");
    return m;
}
export function listModels() {
    return MODELS.slice();
}
export function listModelsByProvider() {
    const out = {
        glm: [],
        openai: [],
        anthropic: [],
        google: [],
        copilot: [],
        deepseek: [],
        mistral: [],
        groq: [],
    };
    for (const m of MODELS) {
        out[m.provider].push(m);
    }
    return out;
}
export function getModelById(id) {
    return MODELS.find((m) => m.id === id) ?? null;
}
export function resolveModelId(input, providerScope) {
    const trimmed = input.trim();
    if (!trimmed)
        return null;
    // Fully-qualified
    if (trimmed.includes("/")) {
        return getModelById(trimmed) ? trimmed : null;
    }
    // Short name within provider scope
    if (providerScope) {
        const candidate = `${providerScope}/${trimmed}`;
        return getModelById(candidate) ? candidate : null;
    }
    // No scope: attempt unique match across providers
    const matches = MODELS.filter((m) => m.id.endsWith(`/${trimmed}`));
    if (matches.length === 1)
        return matches[0].id;
    return null;
}
export function defaultModelForProvider(provider) {
    const models = MODELS.filter((m) => m.provider === provider);
    if (models.length === 0)
        throw new Error(`No models configured for provider ${provider}`);
    return models[0];
}
