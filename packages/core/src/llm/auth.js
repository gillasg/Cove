export const PROVIDER_ENV_KEYS = {
    glm: "GLM_API_KEY",
    openai: "OPENAI_API_KEY",
    anthropic: "ANTHROPIC_API_KEY",
    google: "GEMINI_API_KEY",
    copilot: "COPILOT_TOKEN",
    deepseek: "DEEPSEEK_API_KEY",
    mistral: "MISTRAL_API_KEY",
    groq: "GROQ_API_KEY",
};
export function getProviderEnvKey(provider) {
    return PROVIDER_ENV_KEYS[provider];
}
export function requireEnvKey(model) {
    const key = model.envKey;
    const value = process.env[key];
    if (!value) {
        throw new Error(`Missing ${key}. Set it in ~/.cove/.env or your environment.`);
    }
    return value;
}
export function hasApiKey(model) {
    return !!process.env[model.envKey];
}
export function getAvailableProviders() {
    return Object.keys(PROVIDER_ENV_KEYS).filter((provider) => !!process.env[PROVIDER_ENV_KEYS[provider]]);
}
export function isProviderAvailable(provider) {
    return getAvailableProviders().includes(provider);
}
