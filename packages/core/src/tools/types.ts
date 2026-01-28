import type { AgentRuntime } from "../utils/Semaphore";

export type ToolInput = Record<string, unknown>;

/** Constraints for subagent execution */
export interface SubagentConstraints {
  maxToolCalls?: number;
  maxIterations?: number;
  timeoutMs?: number;
  maxContextPercent?: number;
}

export interface ToolContext {
  abortSignal?: AbortSignal;
  cwd: string;
  /** If set, tools should restrict file operations to this directory */
  workspace?: string;
  /** Model ID for subagent spawning */
  model?: string;
  /** System prompt for subagent spawning */
  systemPrompt?: string;
  /** Dedicated prompt for subagents (if different from main prompt) */
  subagentPrompt?: string;
  /** Available tools for subagent spawning */
  tools?: Tool[];
  
  // === Subagent hierarchy ===
  /** Current subagent nesting depth (0 = top-level agent) */
  subagentDepth?: number;
  /** Maximum allowed subagent nesting depth (default: 2) */
  maxSubagentDepth?: number;
  /** Constraints to apply to child subagents */
  subagentConstraints?: SubagentConstraints;
  /** Shared runtime for concurrency limits */
  runtime?: AgentRuntime;
  
  // === Streaming callbacks ===
  /** Callback for streaming text from subagents */
  onText?: (text: string) => void;
  /** Callback for streaming thinking from subagents */
  onThinking?: (text: string) => void;
  /** Callback when a tool starts executing (for subagent forwarding) */
  onToolStart?: (name: string, args: Record<string, unknown>) => void;
  /** Callback for completed tool calls from subagents */
  onToolCall?: (name: string, args: Record<string, unknown>, result: { ok: boolean; output?: string; error?: string }) => void;
  /** Callback for streaming tool call deltas from subagents */
  onToolCallDelta?: (delta: { index: number; name?: string; argsText?: string }) => void;
  /** Callback when a subagent starts */
  onSubagentStart?: (id: string, description: string) => void;
  /** Callback when a subagent ends */
  onSubagentEnd?: (id: string, result: { ok: boolean; summary: string; toolCount: number; durationMs: number }) => void;
  /** Callback when a tool starts within a subagent */
  onSubagentToolStart?: (subagentId: string, name: string, args: Record<string, unknown>) => void;
  /** Callback when a tool completes within a subagent */
  onSubagentToolEnd?: (subagentId: string, name: string, args: Record<string, unknown>, result: { ok: boolean; output?: string; error?: string }) => void;
  /** Callback for streaming partial tool output (e.g., bash command progress) */
  onToolOutput?: (output: string) => void;
  /** Callback for streaming text from a specific subagent (namespaced) */
  onSubagentChunk?: (subagentId: string, text: string) => void;
  /** Callback for streaming thinking from a specific subagent (namespaced) */
  onSubagentThinking?: (subagentId: string, text: string) => void;
}

export interface DiffLine {
  type: "added" | "removed" | "context";
  content: string;
  oldLineNumber?: number;
  newLineNumber?: number;
}

export interface DiffInfo {
  filePath: string;
  lines: DiffLine[];
  totalChanges: number;
}

/** Standard error codes for tool failures. */
export const ToolErrorCodes = {
  INVALID_ARGS: "invalid_args",
  FILE_NOT_FOUND: "file_not_found",
  PERMISSION_DENIED: "permission",
  TIMEOUT: "timeout",
  WORKSPACE_ESCAPE: "workspace_escape",
  PARSE_ERROR: "parse_error",
  COMMAND_FAILED: "command_failed",
  UNKNOWN: "unknown",
} as const;

export type ToolErrorCode = (typeof ToolErrorCodes)[keyof typeof ToolErrorCodes];

const RETRYABLE_CODES: readonly ToolErrorCode[] = [
  ToolErrorCodes.INVALID_ARGS,
  ToolErrorCodes.FILE_NOT_FOUND,
  ToolErrorCodes.TIMEOUT,
  ToolErrorCodes.WORKSPACE_ESCAPE,
  ToolErrorCodes.PARSE_ERROR,
] as const;

export function isRetryableError(code: ToolErrorCode | undefined): boolean {
  if (!code) return false;
  return RETRYABLE_CODES.includes(code);
}

export interface ToolSuccess {
  ok: true;
  output: string;
  diff?: DiffInfo;
  data?: Record<string, unknown>;
}

export interface ToolFailure {
  ok: false;
  error: string;
  code?: ToolErrorCode;
  canRetry?: boolean;
}

export type ToolResult = ToolSuccess | ToolFailure;

export interface ToolCallError {
  message: string;
  code?: string;
  canRetry: boolean;
}

export interface Tool {
  name: string;
  description: string;
  inputSchema: {
    type: "object";
    properties: Record<string, unknown>;
    required?: string[];
  };
  /** 
   * Concurrency hint for parallel execution.
   * - "parallel": Safe to run concurrently with other tools (read-only, isolated)
   * - "serial": Must run one at a time (file mutations, state changes)
   * Default: "serial"
   */
  concurrency?: "parallel" | "serial";
  execute: (input: ToolInput, ctx: ToolContext) => Promise<ToolResult>;
}
