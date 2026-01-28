import { streamText, tool, type LanguageModel, type CoreMessage, type CoreToolMessage } from "ai";
import { createOpenAI } from "@ai-sdk/openai";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { z } from "zod";
import type { Tool } from "../../tools/types";
import type { CanonicalConversation, CanonicalMessage, ModelInfo } from "../types";
import type { LLMStreamEvent, LLMClient } from "../events";
import { requireEnvKey } from "../auth";

function extractModelId(model: ModelInfo): string {
  // Strip provider prefix: "glm/glm-4.7" → "glm-4.7"
  const parts = model.id.split("/");
  return parts.length > 1 ? parts.slice(1).join("/") : model.id;
}

function createLanguageModel(model: ModelInfo): LanguageModel {
  const apiKey = requireEnvKey(model);
  const modelId = extractModelId(model);

  switch (model.api) {
    case "openai_chat_completions": {
      if (model.baseUrl) {
        // Use OpenAI-compatible for custom endpoints (GLM, etc.)
        const provider = createOpenAICompatible({
          name: model.provider,
          baseURL: model.baseUrl,
          apiKey,
        });
        return provider.chatModel(modelId);
      } else {
        // Standard OpenAI
        const provider = createOpenAI({ apiKey });
        return provider(modelId);
      }
    }

    case "anthropic_messages": {
      const provider = createAnthropic({ apiKey });
      return provider(modelId);
    }

    case "google_generative_ai": {
      const provider = createGoogleGenerativeAI({ apiKey });
      return provider(modelId);
    }

    default:
      throw new Error(`Unsupported API type: ${model.api}`);
  }
}

function toAISDKMessages(messages: CanonicalConversation): CoreMessage[] {
  const out: CoreMessage[] = [];

  for (const msg of messages) {
    // Guard: if content is already an array (AI SDK format leaked through),
    // try to extract the string content
    const content = Array.isArray(msg.content)
      ? (msg.content as Array<{ type: string; text?: string }>)
          .filter((p) => p.type === "text" && p.text)
          .map((p) => p.text)
          .join("")
      : msg.content;

    switch (msg.role) {
      case "system":
        out.push({ role: "system", content });
        break;

      case "user":
        out.push({ role: "user", content });
        break;

      case "assistant":
        if (msg.toolCalls && msg.toolCalls.length > 0) {
          out.push({
            role: "assistant",
            content: [
              ...(content ? [{ type: "text" as const, text: content }] : []),
              ...msg.toolCalls.map((tc) => ({
                type: "tool-call" as const,
                toolCallId: tc.id,
                toolName: tc.name,
                args: tc.args,
              })),
            ],
          });
        } else {
          out.push({ role: "assistant", content });
        }
        break;

      case "tool":
        // toolName is required by AI SDK - get it from providerMeta or use a default
        const toolName = (msg.providerMeta?.toolName as string) || "unknown";
        out.push({
          role: "tool",
          content: [
            {
              type: "tool-result",
              toolCallId: msg.toolCallId || "",
              toolName,
              result: content,
            },
          ],
        } as CoreToolMessage);
        break;
    }
  }

  return out;
}

function jsonSchemaToZod(schema: Record<string, unknown>): z.ZodTypeAny {
  // Simple conversion - for complex schemas, a more robust solution would be needed
  // This handles the common case of object schemas with properties
  if (schema.type === "object" && schema.properties) {
    const properties = schema.properties as Record<string, Record<string, unknown>>;
    const required = (schema.required as string[]) || [];

    const shape: Record<string, z.ZodTypeAny> = {};
    for (const [key, propSchema] of Object.entries(properties)) {
      let zodType: z.ZodTypeAny;

      switch (propSchema.type) {
        case "string":
          zodType = z.string();
          if (propSchema.description) {
            zodType = zodType.describe(propSchema.description as string);
          }
          break;
        case "number":
          zodType = z.number();
          if (propSchema.description) {
            zodType = zodType.describe(propSchema.description as string);
          }
          break;
        case "integer":
          zodType = z.number().int();
          if (propSchema.description) {
            zodType = zodType.describe(propSchema.description as string);
          }
          break;
        case "boolean":
          zodType = z.boolean();
          if (propSchema.description) {
            zodType = zodType.describe(propSchema.description as string);
          }
          break;
        case "array":
          zodType = z.array(z.unknown());
          if (propSchema.description) {
            zodType = zodType.describe(propSchema.description as string);
          }
          break;
        case "object":
          zodType = z.record(z.unknown());
          if (propSchema.description) {
            zodType = zodType.describe(propSchema.description as string);
          }
          break;
        default:
          zodType = z.unknown();
      }

      if (!required.includes(key)) {
        zodType = zodType.optional();
      }

      shape[key] = zodType;
    }

    return z.object(shape);
  }

  return z.record(z.unknown());
}

function toAISDKTools(tools: Tool[]): Record<string, ReturnType<typeof tool>> {
  const result: Record<string, ReturnType<typeof tool>> = {};

  for (const t of tools) {
    result[t.name] = tool({
      description: t.description,
      parameters: jsonSchemaToZod(t.inputSchema as Record<string, unknown>),
    });
  }

  return result;
}

export class UnifiedClient implements LLMClient {
  readonly model: ModelInfo;
  private _languageModel: LanguageModel | null = null;

  constructor(model: ModelInfo) {
    this.model = model;
    // Lazy initialization - don't require API key until first chat
  }

  private getLanguageModel(): LanguageModel {
    if (!this._languageModel) {
      this._languageModel = createLanguageModel(this.model);
    }
    return this._languageModel;
  }

  async *chat(request: {
    messages: CanonicalConversation;
    tools: Tool[];
    abortSignal?: AbortSignal;
  }): AsyncGenerator<LLMStreamEvent> {
    yield { type: "response_start", modelId: this.model.id };

    const normalizeProviderError = (err: Error): Error => {
      const msg = err.message || String(err);

      // If a provider returns a non-English error, normalize it so we don't
      // surface Chinese (or other languages) directly in the TUI.
      const hasCjk = /[\u4e00-\u9fff]/.test(msg);
      if (!hasCjk) return err;

      if (this.model.provider === "glm") {
        // Common GLM concurrency limit error.
        if (msg.startsWith("429") || msg.includes("并发")) {
          return new Error(
            "429 Too many concurrent requests. Reduce concurrency or wait and retry."
          );
        }
      }

      return new Error("Request failed. Provider returned a non-English error message.");
    };

    try {
      const result = streamText({
        model: this.getLanguageModel(),
        messages: toAISDKMessages(request.messages),
        tools: request.tools.length > 0 ? toAISDKTools(request.tools) : undefined,
        abortSignal: request.abortSignal,
      });

      for await (const part of result.fullStream) {
        switch (part.type) {
          case "text-delta":
            yield { type: "text_delta", text: part.textDelta };
            break;

          case "reasoning":
            // Handle thinking/reasoning content
            yield { type: "thinking_delta", text: part.textDelta };
            break;

          case "tool-call":
            yield {
              type: "tool_call",
              toolCall: {
                id: part.toolCallId,
                name: part.toolName,
                args: part.args as Record<string, unknown>,
              },
            };
            break;

          case "tool-call-delta":
            // Streaming tool call delta
            yield {
              type: "tool_call_delta",
              index: 0, // AI SDK doesn't provide index
              id: part.toolCallId,
              name: part.toolName,
              argsText: part.argsTextDelta,
            };
            break;

          case "finish":
            yield {
              type: "usage",
              promptTokens: part.usage?.promptTokens,
              completionTokens: part.usage?.completionTokens,
              totalTokens: part.usage ? part.usage.promptTokens + part.usage.completionTokens : undefined,
            };
            break;

          case "error":
            yield {
              type: "error",
              error: normalizeProviderError(
                part.error instanceof Error ? part.error : new Error(String(part.error))
              ),
            };
            break;
        }
      }

      yield { type: "response_done", model: this.model };
    } catch (error) {
      yield {
        type: "error",
        error: normalizeProviderError(error instanceof Error ? error : new Error(String(error))),
      };
    }
  }
}
