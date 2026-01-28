/**
 * Self-Improvement Loop type definitions
 */

import type { TaskResult } from "./benchmark-types";

export interface ImproveOptions {
  benchFile: string;
  maxIterations: number;
  maxDiffLines?: number;
  dryRun?: boolean;
  verbose?: boolean;
  reportFile?: string;
}

export interface Guardrails {
  maxDiffLines: number;
  maxFilesChanged: number;
  requireTypecheck: boolean;
  forbiddenPaths: string[];
  allowSelfModify: boolean;
}

export const DEFAULT_GUARDRAILS: Guardrails = {
  maxDiffLines: 500,
  maxFilesChanged: 10,
  requireTypecheck: true,
  forbiddenPaths: ["node_modules", ".git", "package-lock.json", "bun.lock"],
  allowSelfModify: false,
};

export type DiagnosisCategory =
  | "tool_protocol"
  | "context_missing"
  | "planning"
  | "brittle_edit"
  | "test_failure"
  | "timeout"
  | "other";

export interface Diagnosis {
  taskId: string;
  category: DiagnosisCategory;
  rootCause: string;
  filesImplicated: string[];
  proposedFix: string;
  confidence: "high" | "medium" | "low";
}

export interface ProposedFix {
  diagnosis: Diagnosis;
  patch: string;
  targetFiles: string[];
  description: string;
}

export interface FixResult {
  diagnosis: Diagnosis;
  applied: boolean;
  verified: boolean;
  error?: string;
}

export interface IterationResult {
  iteration: number;
  beforePassRate: number;
  afterPassRate: number;
  fixesAttempted: number;
  fixesSucceeded: number;
  fixesFailed: number;
  fixes: FixResult[];
}

export interface ImproveReport {
  timestamp: string;
  model: string;
  iterations: IterationResult[];
  initialPassRate: number;
  finalPassRate: number;
  totalFixesApplied: number;
  improvement: number;
}
