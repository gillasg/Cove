/**
 * Benchmark type definitions
 */

export interface BenchmarkTask {
  id: string;
  description?: string;
  setup?: {
    commands?: string[];
    files?: Record<string, string>;
  };
  turns: Array<{
    user: string;
  }>;
  verify: BenchmarkVerification[];
  constraints?: {
    timeout_seconds?: number;
    max_tool_calls?: number;
    max_iterations?: number;
    max_context_percent?: number;
  };
}

export type BenchmarkVerification =
  | { type: "command"; cmd: string; expect_exit: number }
  | { type: "file_exists"; path: string }
  | { type: "file_contains"; path: string; pattern: string }
  | { type: "file_not_contains"; path: string; pattern: string }
  | { type: "file_equals"; path: string; content: string };

export interface TurnMetrics {
  duration_ms: number;
  context_used: number;
  context_limit: number;
  context_percent: number;
  tool_calls: number;
  tool_successes: number;
  tool_failures: number;
}

export interface TaskResult {
  id: string;
  passed: boolean;
  error?: string;
  verification_results: VerificationResult[];
  turns: TurnResult[];
  metrics: TaskMetrics;
  workspace: string;
}

export interface TurnResult {
  user: string;
  response: string;
  metrics: TurnMetrics;
}

export interface VerificationResult {
  verification: BenchmarkVerification;
  passed: boolean;
  output?: string;
  error?: string;
}

export interface TaskMetrics {
  total_duration_ms: number;
  total_tool_calls: number;
  tool_success_rate: number;
  total_context_used: number;
  context_limit: number;
  turns_count: number;
}

export interface EnvironmentInfo {
  bunVersion: string;
  platform: string;
  arch: string;
  coveVersion: string;
  gitSha: string;
}

export interface BenchmarkReport {
  timestamp: string;
  model: string;
  total_tasks: number;
  passed_tasks: number;
  failed_tasks: number;
  pass_rate: number;
  aggregate_metrics: AggregateMetrics;
  tasks: TaskResult[];
  environment: EnvironmentInfo;
}

export interface AggregateMetrics {
  total_duration_ms: number;
  avg_duration_ms: number;
  total_tool_calls: number;
  avg_tool_calls_per_task: number;
  overall_tool_success_rate: number;
  avg_context_percent: number;
}

export interface BenchmarkOptions {
  tasksFile: string;
  reportFile?: string;
  model?: string;
  verbose?: boolean;
  concurrency?: number;
  repeat?: number;
}
