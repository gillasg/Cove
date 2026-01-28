/**
 * Test Utilities
 *
 * Shared utilities for testing across the Cove project.
 */

import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdirSync, rmSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { Agent, type ChatCallbacks, type ChatOptions } from "../agent";
import { setSessionConfig } from "../session";
import { tools } from "../tools/registry";

/**
 * Creates a temporary directory for testing
 *
 * @param prefix - Optional prefix for the directory name
 * @returns Path to the created temporary directory
 */
export function createTempDir(prefix = "cove-test-"): string {
  const testDir = join(tmpdir(), `${prefix}${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  mkdirSync(testDir, { recursive: true });
  return testDir;
}

/**
 * Safely removes a directory and all its contents
 *
 * @param path - Path to the directory to remove
 */
export function cleanupDir(path: string): void {
  if (existsSync(path)) {
    try {
      rmSync(path, { recursive: true, force: true });
    } catch (error) {
      console.warn(`Failed to cleanup directory ${path}:`, error);
    }
  }
}

/**
 * Creates a file with specified content
 *
 * @param path - Path where to create the file
 * @param content - Content to write to the file
 */
export function createFile(path: string, content: string): void {
  const dir = path.split("/").slice(0, -1).join("/");
  if (dir && !existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  writeFileSync(path, content, "utf-8");
}

/**
 * Reads a file's contents
 *
 * @param path - Path to the file
 * @returns File contents
 */
export function readFile(path: string): string {
  return readFileSync(path, "utf-8");
}

/**
 * Executes a function with a temporary directory, cleaning up afterwards
 *
 * @param fn - Function to execute with the temporary directory path
 * @param prefix - Optional prefix for the temporary directory
 */
export function withTempDir(fn: (dir: string) => void | Promise<void>, prefix = "cove-test-"): void | Promise<void> {
  const testDir = createTempDir(prefix);
  try {
    return fn(testDir);
  } finally {
    cleanupDir(testDir);
  }
}

/**
 * Creates a test agent with common configuration
 *
 * @param options - Agent configuration options
 * @returns Configured Agent instance
 */
export function createTestAgent(options: {
  workspace?: string;
  modelId?: string;
  systemPrompt?: string;
  tools?: string[];
} = {}): Agent {
  const {
    workspace = tmpdir(),
    modelId = "openai/gpt-4o-mini",
    systemPrompt = "",
    tools: toolNames = undefined,
  } = options;

  // Configure session storage to use temp directory
  setSessionConfig({
    getConfigDir: () => workspace,
  });

  const agentTools = toolNames
    ? tools.filter((t) => toolNames.includes(t.name))
    : tools;

  return new Agent(agentTools, systemPrompt, {
    modelId,
    workspace,
  });
}

/**
 * Type-safe callback tracker for testing
 */
export class CallbackTracker implements ChatCallbacks {
  onUserMessage: string[] = [];
  onAssistantMessage: string[] = [];
  onToolCall: Array<{ tool: string; args: any }> = [];
  onToolResult: Array<{ tool: string; result: any }> = [];
  onError: Array<{ error: Error }> = [];
  onSubagentStart: string[] = [];
  onSubagentEnd: string[] = [];
  onIteration: number[] = [];
  onThinking: string[] = [];

  reset(): void {
    this.onUserMessage = [];
    this.onAssistantMessage = [];
    this.onToolCall = [];
    this.onToolResult = [];
    this.onError = [];
    this.onSubagentStart = [];
    this.onSubagentEnd = [];
    this.onIteration = [];
    this.onThinking = [];
  }

  assertCalled(callbackName: keyof CallbackTracker, times?: number): void {
    const calls = this[callbackName];
    if (!Array.isArray(calls)) {
      throw new Error(`${callbackName} is not tracked`);
    }
    if (times !== undefined && calls.length !== times) {
      throw new Error(`Expected ${callbackName} to be called ${times} times, but was called ${calls.length} times`);
    }
    if (calls.length === 0) {
      throw new Error(`${callbackName} was not called`);
    }
  }

  assertNotCalled(callbackName: keyof CallbackTracker): void {
    const calls = this[callbackName];
    if (!Array.isArray(calls)) {
      throw new Error(`${callbackName} is not tracked`);
    }
    if (calls.length > 0) {
      throw new Error(`${callbackName} was called ${calls.length} times, expected 0`);
    }
  }

  getLast<T>(callbackName: keyof CallbackTracker): T | undefined {
    const calls = this[callbackName];
    if (!Array.isArray(calls)) {
      return undefined;
    }
    return calls[calls.length - 1] as T;
  }

  getCount(callbackName: keyof CallbackTracker): number {
    const calls = this[callbackName];
    return Array.isArray(calls) ? calls.length : 0;
  }

  // ChatCallbacks implementation
  onUserMessage?(message: string): void {
    this.onUserMessage.push(message);
  }

  onAssistantMessage?(message: string): void {
    this.onAssistantMessage.push(message);
  }

  onToolCall?(tool: string, args: any): void {
    this.onToolCall.push({ tool, args });
  }

  onToolResult?(tool: string, result: any): void {
    this.onToolResult.push({ tool, result });
  }

  onError?(error: Error): void {
    this.onError.push({ error });
  }

  onSubagentStart?(subagentId: string): void {
    this.onSubagentStart.push(subagentId);
  }

  onSubagentEnd?(subagentId: string): void {
    this.onSubagentEnd.push(subagentId);
  }

  onIteration?(iteration: number): void {
    this.onIteration.push(iteration);
  }

  onThinking?(content: string): void {
    this.onThinking.push(content);
  }
}

/**
 * Creates test files for file operation tests
 */
export function createTestFiles(workspace: string, files: Record<string, string>): void {
  for (const [path, content] of Object.entries(files)) {
    createFile(join(workspace, path), content);
  }
}

/**
 * Waits for a specified amount of time
 *
 * @param ms - Milliseconds to wait
 */
export function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Creates a promise that resolves after a condition is met
 *
 * @param condition - Function that returns true when condition is met
 * @param timeout - Maximum time to wait in milliseconds (default: 5000)
 * @param interval - Check interval in milliseconds (default: 100)
 */
export async function waitForCondition(
  condition: () => boolean,
  timeout = 5000,
  interval = 100
): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (condition()) {
      return;
    }
    await wait(interval);
  }
  throw new Error(`Condition not met within ${timeout}ms`);
}

/**
 * Wraps a function to track calls
 *
 * @param fn - Function to wrap
 * @returns Wrapped function with tracking
 */
export function trackCalls<T extends (...args: any[]) => any>(fn: T): T & { calls: any[]; callCount: number } {
  const wrapped = ((...args: any[]) => {
    wrapped.calls.push(args);
    return fn(...args);
  }) as T & { calls: any[]; callCount: number };

  wrapped.calls = [];
  Object.defineProperty(wrapped, "callCount", {
    get() { return this.calls.length; },
  });

  return wrapped;
}

/**
 * Mock implementation of a tool result
 */
export function mockToolResult(ok: boolean, data?: any, error?: string) {
  return { ok, ...data, ...(error && { error }) };
}

/**
 * Creates a mock error for testing
 */
export function createMockError(message: string, code?: string): Error {
  const error = new Error(message);
  if (code) {
    (error as any).code = code;
  }
  return error;
}

/**
 * Helper to run async tests with timeout
 *
 * @param fn - Async function to run
 * @param timeout - Timeout in milliseconds
 */
export async function withTimeout(fn: () => Promise<void>, timeout = 5000): Promise<void> {
  const timeoutPromise = new Promise<void>((_, reject) => {
    setTimeout(() => reject(new Error(`Test timed out after ${timeout}ms`)), timeout);
  });
  await Promise.race([fn(), timeoutPromise]);
}

/**
 * Creates a random string for testing
 *
 * @param length - Length of the random string
 */
export function randomString(length = 8): string {
  return Math.random().toString(36).substring(2, 2 + length);
}

/**
 * Creates a test workspace with common structure
 */
export function createTestWorkspace(root: string): void {
  const structure = {
    "package.json": JSON.stringify({
      name: "test-project",
      version: "1.0.0",
    }, null, 2),
    "README.md": "# Test Project\n\nThis is a test project.",
    "src/index.ts": `export function hello(name: string): string {\n  return \`Hello, \${name}!\`;\n}\n`,
    "src/utils.ts": `export function add(a: number, b: number): number {\n  return a + b;\n}\n`,
  };

  createTestFiles(root, structure);
}

/**
 * Type assertion helper
 */
export function assertType<T>(_value: T): void {
  // This function is only for type checking at compile time
  // It does nothing at runtime
}

/**
 * Asserts that a value is not null or undefined
 */
export function assertNotNil<T>(value: T | null | undefined, message = "Value should not be null or undefined"): T {
  if (value === null || value === undefined) {
    throw new Error(message);
  }
  return value;
}
