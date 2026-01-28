import { getModelById, getDefaultModel } from "./models";
import { UnifiedClient } from "./providers/unified";
export function createLLMClient(modelId) {
    const model = (modelId ? getModelById(modelId) : null) ?? getDefaultModel();
    if (!model) {
        throw new Error(`Unknown model: ${modelId}`);
    }
    return new UnifiedClient(model);
}
