/**
 * Unified Tracing System for Cove
 * Emits structured events for debugging, benchmarks, and JSON mode.
 */

export type TraceEventType =
  | "turn_start"
  | "llm_start"
  | "llm_end"
  | "tool_start"
  | "tool_end"
  | "turn_end"
  | "context_compact"
  | "error";

export interface TurnStartEvent {
  type: "turn_start";
  timestamp: string;
  message: string;
  turnIndex: number;
}

export interface LLMStartEvent {
  type: "llm_start";
  timestamp: string;
  model: string;
  iterationIndex: number;
}

export interface LLMEndEvent {
  type: "llm_end";
  timestamp: string;
  tokensUsed?: number;
  durationMs: number;
  hasToolCalls: boolean;
}

export interface ToolStartEvent {
  type: "tool_start";
  timestamp: string;
  name: string;
  args: unknown;
  callId: string;
}

export interface ToolEndEvent {
  type: "tool_end";
  timestamp: string;
  name: string;
  callId: string;
  ok: boolean;
  durationMs: number;
  outputLength?: number;
  truncated?: boolean;
}

export interface TurnEndEvent {
  type: "turn_end";
  timestamp: string;
  stoppedReason: StoppedReason;
  totalIterations: number;
  totalToolCalls: number;
  durationMs: number;
}

export interface ContextCompactEvent {
  type: "context_compact";
  timestamp: string;
  beforeTokens: number;
  afterTokens: number;
}

export interface ErrorEvent {
  type: "error";
  timestamp: string;
  message: string;
  code?: string;
}

export type TraceEvent =
  | TurnStartEvent
  | LLMStartEvent
  | LLMEndEvent
  | ToolStartEvent
  | ToolEndEvent
  | TurnEndEvent
  | ContextCompactEvent
  | ErrorEvent;

export type StoppedReason =
  | "complete"
  | "max_tool_calls"
  | "max_iterations"
  | "timeout"
  | "context_limit"
  | "aborted"
  | "error";

export type TraceListener = (event: TraceEvent) => void;

/**
 * Trace emitter that manages listeners and emits events.
 */
export class TraceEmitter {
  private listeners: Set<TraceListener> = new Set();

  subscribe(listener: TraceListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(event: TraceEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // Don't let listener errors break the agent
      }
    }
  }

  turnStart(message: string, turnIndex: number): void {
    this.emit({
      type: "turn_start",
      timestamp: new Date().toISOString(),
      message,
      turnIndex,
    });
  }

  llmStart(model: string, iterationIndex: number): void {
    this.emit({
      type: "llm_start",
      timestamp: new Date().toISOString(),
      model,
      iterationIndex,
    });
  }

  llmEnd(durationMs: number, hasToolCalls: boolean, tokensUsed?: number): void {
    this.emit({
      type: "llm_end",
      timestamp: new Date().toISOString(),
      tokensUsed,
      durationMs,
      hasToolCalls,
    });
  }

  toolStart(name: string, args: unknown, callId: string): void {
    this.emit({
      type: "tool_start",
      timestamp: new Date().toISOString(),
      name,
      args,
      callId,
    });
  }

  toolEnd(
    name: string,
    callId: string,
    ok: boolean,
    durationMs: number,
    outputLength?: number,
    truncated?: boolean
  ): void {
    this.emit({
      type: "tool_end",
      timestamp: new Date().toISOString(),
      name,
      callId,
      ok,
      durationMs,
      outputLength,
      truncated,
    });
  }

  turnEnd(
    stoppedReason: StoppedReason,
    totalIterations: number,
    totalToolCalls: number,
    durationMs: number
  ): void {
    this.emit({
      type: "turn_end",
      timestamp: new Date().toISOString(),
      stoppedReason,
      totalIterations,
      totalToolCalls,
      durationMs,
    });
  }

  contextCompact(beforeTokens: number, afterTokens: number): void {
    this.emit({
      type: "context_compact",
      timestamp: new Date().toISOString(),
      beforeTokens,
      afterTokens,
    });
  }

  error(message: string, code?: string): void {
    this.emit({
      type: "error",
      timestamp: new Date().toISOString(),
      message,
      code,
    });
  }
}

// Global tracer instance for convenience
export const globalTracer = new TraceEmitter();
