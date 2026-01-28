/**
 * JSON CLI mode for Cove
 * Enables AI agents to interact with Cove programmatically via NDJSON.
 * 
 * Usage:
 *   echo '{"prompt":"What is 2+2?"}' | cove --json
 *   cove --json '{"prompt":"Hello"}'
 *   cove --json --final-only '{"prompt":"Hello"}'  # Single JSON response
 */

import type { Agent, ChatCallbacks, DiffInfo, CanonicalMessage, ToolResult } from "@cove/core";
import { appendFileSync, existsSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";

// Schema version for future compatibility
const SCHEMA_VERSION = 1;

// NDJSON event types
export interface RunStartEvent {
  type: "run_start";
  run_id: string;
  model: string;
  schema_version: number;
  timestamp: string;
}

export interface TextDeltaEvent {
  type: "text_delta";
  text: string;
}

export interface ThinkingDeltaEvent {
  type: "thinking_delta";
  text: string;
}

export interface ToolCallEvent {
  type: "tool_call";
  name: string;
  args: Record<string, unknown>;
  call_id: string;
}

export interface ToolResultEvent {
  type: "tool_result";
  call_id: string;
  ok: boolean;
  output?: string;
  error?: string;
  diff?: DiffInfo;
}

export interface RunEndEvent {
  type: "run_end";
  run_id: string;
  status: "success" | "error" | "aborted";
  response: string;
  conversation: CanonicalMessage[];
  metrics: {
    context_used: number;
    context_limit: number;
    context_percent: number;
    duration_ms: number;
    tool_calls: number;
  };
  error?: string;
}

export type NDJSONEvent =
  | RunStartEvent
  | TextDeltaEvent
  | ThinkingDeltaEvent
  | ToolCallEvent
  | ToolResultEvent
  | RunEndEvent;

// Input request schema
export interface JsonRequest {
  prompt: string;
  session?: string;
  model?: string;
  workspace?: string;
}

export interface JsonModeOptions {
  finalOnly?: boolean;
  workspace?: string;
  inlineJson?: string;
}

function emit(event: NDJSONEvent): void {
  console.log(JSON.stringify(event));
}

export async function runJsonMode(
  agent: Agent,
  options: JsonModeOptions
): Promise<void> {
  const startTime = Date.now();
  let toolCallCount = 0;
  const events: NDJSONEvent[] = [];
  let callIdCounter = 0;
  
  // Generate unique run_id
  const runId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

  // Read input
  let input: JsonRequest;
  try {
    let rawInput: string;
    if (options.inlineJson) {
      rawInput = options.inlineJson;
    } else {
      // Read from stdin
      rawInput = await Bun.stdin.text();
    }
    input = JSON.parse(rawInput);
  } catch (e) {
    const errorEvent: RunEndEvent = {
      type: "run_end",
      run_id: runId,
      status: "error",
      response: "",
      conversation: [],
      metrics: {
        context_used: 0,
        context_limit: 0,
        context_percent: 0,
        duration_ms: Date.now() - startTime,
        tool_calls: 0,
      },
      error: `Invalid JSON input: ${e instanceof Error ? e.message : String(e)}`,
    };
    emit(errorEvent);
    process.exit(1);
  }

  if (!input.prompt) {
    const errorEvent: RunEndEvent = {
      type: "run_end",
      run_id: runId,
      status: "error",
      response: "",
      conversation: [],
      metrics: {
        context_used: 0,
        context_limit: 0,
        context_percent: 0,
        duration_ms: Date.now() - startTime,
        tool_calls: 0,
      },
      error: "Missing required field: prompt",
    };
    emit(errorEvent);
    process.exit(1);
  }

  // Set model if specified
  if (input.model) {
    try {
      agent.setModel(input.model);
    } catch (e) {
      const errorEvent: RunEndEvent = {
        type: "run_end",
        run_id: runId,
        status: "error",
        response: "",
        conversation: [],
        metrics: {
          context_used: 0,
          context_limit: 0,
          context_percent: 0,
          duration_ms: Date.now() - startTime,
          tool_calls: 0,
        },
        error: `Invalid model: ${e instanceof Error ? e.message : String(e)}`,
      };
      emit(errorEvent);
      process.exit(1);
    }
  }

  const workspace = options.workspace ?? input.workspace ?? process.cwd();

  // Helper to emit or buffer events
  const emitEvent = (event: NDJSONEvent) => {
    events.push(event);
    if (!options.finalOnly) {
      emit(event);
    }
  };

  // Emit run_start
  const runStartEvent: RunStartEvent = {
    type: "run_start",
    run_id: runId,
    model: agent.getModelId(),
    schema_version: SCHEMA_VERSION,
    timestamp: new Date().toISOString(),
  };
  emitEvent(runStartEvent);

  // Set up callbacks
  const callbacks: ChatCallbacks = {
    onChunk: (text) => {
      emitEvent({ type: "text_delta", text });
    },
    onThinking: (text) => {
      emitEvent({ type: "thinking_delta", text });
    },
    onToolCall: (name: string, args: Record<string, unknown>, result: ToolResult, diff?: DiffInfo) => {
      toolCallCount++;
      const callId = `call_${callIdCounter++}`;
      
      // Emit tool_call event
      const toolCallEvent: ToolCallEvent = {
        type: "tool_call",
        name,
        args,
        call_id: callId,
      };
      emitEvent(toolCallEvent);

      // Emit tool_result event
      const toolResultEvent: ToolResultEvent = result.ok
        ? {
            type: "tool_result",
            call_id: callId,
            ok: true,
            output: result.output,
            ...(diff ? { diff } : {}),
          }
        : {
            type: "tool_result",
            call_id: callId,
            ok: false,
            error: result.error,
          };
      emitEvent(toolResultEvent);
    },
  };

  let response = "";
  let status: "success" | "error" | "aborted" = "success";
  let errorMessage: string | undefined;

  try {
    response = await agent.chat(input.prompt, callbacks);
  } catch (e) {
    if (e instanceof Error && e.name === "AbortError") {
      status = "aborted";
      response = (e as any).partialText ?? "";
    } else {
      status = "error";
      errorMessage = e instanceof Error ? e.message : String(e);
    }
  }

  // Get final metrics
  const contextUsage = agent.getContextUsage();

  // Create run_end event
  const runEndEvent: RunEndEvent = {
    type: "run_end",
    run_id: runId,
    status,
    response,
    conversation: agent.getConversation(),
    metrics: {
      context_used: contextUsage.used,
      context_limit: contextUsage.limit,
      context_percent: contextUsage.percent,
      duration_ms: Date.now() - startTime,
      tool_calls: toolCallCount,
    },
    ...(errorMessage ? { error: errorMessage } : {}),
  };

  // Always buffer for trace, but only emit to stdout once
  events.push(runEndEvent);
  if (!options.finalOnly) {
    emit(runEndEvent);
  }

  // Save trace if workspace is specified
  if (workspace) {
    try {
      const traceDir = resolve(workspace);
      if (!existsSync(traceDir)) {
        mkdirSync(traceDir, { recursive: true });
      }
      const tracePath = join(traceDir, "trace.ndjson");
      const traceContent = events.map((e) => JSON.stringify(e)).join("\n") + "\n";
      appendFileSync(tracePath, traceContent);
    } catch {
      // Silently fail trace saving - don't interrupt the main flow
    }
  }

  // For --final-only mode, output just the run_end event (after trace is saved)
  if (options.finalOnly) {
    emit(runEndEvent);
  }
}
