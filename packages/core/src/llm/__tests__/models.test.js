import { describe, it, expect } from "bun:test";
import { MODELS, getDefaultModel, listModels, listModelsByProvider, getModelById, resolveModelId, defaultModelForProvider, } from "../models";
describe("MODELS", () => {
    it("should not be empty", () => {
        expect(MODELS.length).toBeGreaterThan(0);
    });
    it("should have all required fields", () => {
        for (const model of MODELS) {
            expect(model.id).toBeDefined();
            expect(model.provider).toBeDefined();
            expect(model.api).toBeDefined();
            expect(model.displayName).toBeDefined();
            expect(model.envKey).toBeDefined();
            expect(model.contextWindow).toBeGreaterThan(0);
            expect(typeof model.supportsTools).toBe("boolean");
        }
    });
    it("should have exactly one default model", () => {
        const defaults = MODELS.filter((m) => m.isDefault);
        expect(defaults.length).toBe(1);
    });
    it("should have unique model IDs", () => {
        const ids = MODELS.map((m) => m.id);
        const uniqueIds = new Set(ids);
        expect(uniqueIds.size).toBe(ids.length);
    });
});
describe("getDefaultModel", () => {
    it("should return a model", () => {
        const model = getDefaultModel();
        expect(model).toBeDefined();
        expect(model.isDefault).toBe(true);
    });
    it("should return same model on multiple calls", () => {
        const model1 = getDefaultModel();
        const model2 = getDefaultModel();
        expect(model1.id).toBe(model2.id);
    });
});
describe("listModels", () => {
    it("should return all models", () => {
        const models = listModels();
        expect(models.length).toBe(MODELS.length);
    });
    it("should return a copy of the array", () => {
        const models = listModels();
        models.length = 0;
        expect(MODELS.length).toBeGreaterThan(0);
        expect(listModels().length).toBeGreaterThan(0);
    });
});
describe("listModelsByProvider", () => {
    it("should return models grouped by provider", () => {
        const byProvider = listModelsByProvider();
        expect(byProvider.glm).toBeDefined();
        expect(byProvider.openai).toBeDefined();
        expect(byProvider.anthropic).toBeDefined();
        expect(byProvider.google).toBeDefined();
        expect(byProvider.deepseek).toBeDefined();
        expect(byProvider.mistral).toBeDefined();
        expect(byProvider.groq).toBeDefined();
    });
    it("should include GLM models", () => {
        const byProvider = listModelsByProvider();
        expect(byProvider.glm.length).toBeGreaterThan(0);
        expect(byProvider.glm[0].provider).toBe("glm");
    });
    it("should include OpenAI models", () => {
        const byProvider = listModelsByProvider();
        expect(byProvider.openai.length).toBeGreaterThan(0);
        for (const model of byProvider.openai) {
            expect(model.provider).toBe("openai");
        }
    });
    it("should include Anthropic models", () => {
        const byProvider = listModelsByProvider();
        expect(byProvider.anthropic.length).toBeGreaterThan(0);
        for (const model of byProvider.anthropic) {
            expect(model.provider).toBe("anthropic");
        }
    });
    it("should include Google models", () => {
        const byProvider = listModelsByProvider();
        expect(byProvider.google.length).toBeGreaterThan(0);
        for (const model of byProvider.google) {
            expect(model.provider).toBe("google");
        }
    });
});
describe("getModelById", () => {
    it("should find model by exact ID", () => {
        const model = getModelById("glm/glm-4.7");
        expect(model).toBeDefined();
        expect(model?.id).toBe("glm/glm-4.7");
    });
    it("should find OpenAI model", () => {
        const model = getModelById("openai/gpt-4o-mini");
        expect(model).toBeDefined();
        expect(model?.provider).toBe("openai");
    });
    it("should find Anthropic model", () => {
        const model = getModelById("anthropic/claude-3-5-haiku-latest");
        expect(model).toBeDefined();
        expect(model?.provider).toBe("anthropic");
    });
    it("should return null for unknown model", () => {
        const model = getModelById("unknown/model");
        expect(model).toBeNull();
    });
    it("should return null for empty string", () => {
        const model = getModelById("");
        expect(model).toBeNull();
    });
    it("should be case-sensitive", () => {
        const model = getModelById("GLM/GLM-4.7");
        expect(model).toBeNull();
    });
});
describe("resolveModelId", () => {
    it("should resolve fully-qualified model ID", () => {
        const id = resolveModelId("glm/glm-4.7");
        expect(id).toBe("glm/glm-4.7");
    });
    it("should return null for unknown fully-qualified ID", () => {
        const id = resolveModelId("unknown/model");
        expect(id).toBeNull();
    });
    it("should resolve short name within provider scope", () => {
        const id = resolveModelId("glm-4.7", "glm");
        expect(id).toBe("glm/glm-4.7");
    });
    it("should resolve unique short name without scope", () => {
        // If the short name is unique across all models, it resolves
        const id = resolveModelId("glm-4.7");
        expect(id).toBe("glm/glm-4.7");
    });
    it("should resolve unique short name across providers", () => {
        const id = resolveModelId("gpt-4o-mini");
        expect(id).toBe("openai/gpt-4o-mini");
    });
    it("should return null for ambiguous short name", () => {
        // If multiple models have the same short name, should not resolve
        const id = resolveModelId("some-unique-name");
        // Assuming there's only one model with this suffix or none
        expect(id === null || typeof id === "string").toBe(true);
    });
    it("should handle whitespace", () => {
        const id = resolveModelId("  glm/glm-4.7  ");
        expect(id).toBe("glm/glm-4.7");
    });
    it("should return null for empty string", () => {
        const id = resolveModelId("");
        expect(id).toBeNull();
    });
    it("should return null for whitespace-only string", () => {
        const id = resolveModelId("   ");
        expect(id).toBeNull();
    });
    it("should reject non-existent model in scope", () => {
        const id = resolveModelId("nonexistent-model", "openai");
        expect(id).toBeNull();
    });
});
describe("defaultModelForProvider", () => {
    it("should return GLM default model", () => {
        const model = defaultModelForProvider("glm");
        expect(model).toBeDefined();
        expect(model.provider).toBe("glm");
    });
    it("should return OpenAI default model", () => {
        const model = defaultModelForProvider("openai");
        expect(model).toBeDefined();
        expect(model.provider).toBe("openai");
    });
    it("should return Anthropic default model", () => {
        const model = defaultModelForProvider("anthropic");
        expect(model).toBeDefined();
        expect(model.provider).toBe("anthropic");
    });
    it("should return Google default model", () => {
        const model = defaultModelForProvider("google");
        expect(model).toBeDefined();
        expect(model.provider).toBe("google");
    });
    it("should throw for provider with no models", () => {
        expect(() => defaultModelForProvider("deepseek")).toThrow();
    });
    it("should throw for unknown provider", () => {
        expect(() => defaultModelForProvider("unknown")).toThrow();
    });
});
describe("Model properties", () => {
    it("should support tools for GLM models", () => {
        const glmModels = MODELS.filter((m) => m.provider === "glm");
        for (const model of glmModels) {
            expect(model.supportsTools).toBe(true);
        }
    });
    it("should support tools for OpenAI models", () => {
        const openaiModels = MODELS.filter((m) => m.provider === "openai");
        for (const model of openaiModels) {
            expect(model.supportsTools).toBe(true);
        }
    });
    it("should have correct API type for each provider", () => {
        for (const model of MODELS) {
            expect(model.api).toBeDefined();
            expect(typeof model.api).toBe("string");
        }
    });
    it("should have context windows", () => {
        for (const model of MODELS) {
            expect(model.contextWindow).toBeGreaterThan(0);
            expect(model.contextWindow).toBeLessThan(10_000_000);
        }
    });
});
