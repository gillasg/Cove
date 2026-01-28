import type { LLMClient } from "./events";
import type { ModelInfo } from "./types";
import { getModelById, getDefaultModel } from "./models";
import { UnifiedClient } from "./providers/unified";

export function createLLMClient(modelId?: string): LLMClient {
  const model: ModelInfo = (modelId ? getModelById(modelId) : null) ?? getDefaultModel();

  if (!model) {
    throw new Error(`Unknown model: ${modelId}`);
  }

  return new UnifiedClient(model);
}
