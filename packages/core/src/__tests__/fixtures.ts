/**
 * Test Fixtures
 *
 * Common test data and fixtures for testing across the Cove project.
 */

import { type ChatCallbacks, type ChatMetrics, type ChatResponse } from "../agent";

/**
 * Mock agent responses
 */
export const mockResponses = {
  simple: "Hello! How can I help you today?",
  code: "```typescript\nfunction greet(name: string): string {\n  return `Hello, ${name}!`;\n}\n```",
  multiLine: "Line 1\nLine 2\nLine 3",
  withToolCall: "I'll read the file for you.",
};

/**
 * Mock file contents
 */
export const mockFiles = {
  "package.json": JSON.stringify({
    name: "test-project",
    version: "1.0.0",
    description: "A test project",
    scripts: {
      test: "bun test",
      build: "bun run build",
    },
  }, null, 2),

  "README.md": `# Test Project

This is a test project for testing purposes.

## Installation

\`\`\`bash
bun install
\`\`\`

## Usage

\`\`\`bash
bun run test
\`\`\`
`,

  "tsconfig.json": JSON.stringify({
    compilerOptions: {
      target: "ESNext",
      module: "ESNext",
      strict: true,
      jsx: "react-jsx",
    },
  }, null, 2),

  ".gitignore": `node_modules/
dist/
*.log
.DS_Store
`,

  "src/index.ts": `export function hello(name: string): string {
  return \`Hello, \${name}!\`;
}

export function add(a: number, b: number): number {
  return a + b;
}

export const VERSION = "1.0.0";
`,

  "src/utils.ts": `export function multiply(a: number, b: number): number {
  return a * b;
}

export function divide(a: number, b: number): number {
  if (b === 0) {
    throw new Error("Division by zero");
  }
  return a / b;
}
`,

  ".env.example": `API_KEY=your-api-key-here
DATABASE_URL=your-database-url
DEBUG=false
`,

  "test/example.test.ts": `import { describe, it, expect } from "bun:test";
import { hello, add } from "../src/index";

describe("index", () => {
  it("should greet by name", () => {
    expect(hello("World")).toBe("Hello, World!");
  });

  it("should add numbers", () => {
    expect(add(2, 3)).toBe(5);
  });
});
`,
};

/**
 * Mock chat metrics
 */
export function createMockMetrics(overrides: Partial<ChatMetrics> = {}): ChatMetrics {
  return {
    iterations: 1,
    toolCalls: 0,
    tokensIn: 100,
    tokensOut: 50,
    contextPercent: 5,
    durationMs: 1000,
    ...overrides,
  };
}

/**
 * Mock chat response
 */
export function createMockResponse(overrides: Partial<ChatResponse> = {}): ChatResponse {
  return {
    response: mockResponses.simple,
    metrics: createMockMetrics(),
    stoppedReason: "complete",
    ...overrides,
  };
}

/**
 * Mock LLM configurations
 */
export const mockLLMConfigs = {
  openai: {
    id: "openai/gpt-4o-mini",
    provider: "openai",
    apiKey: "sk-test-key",
  },
  anthropic: {
    id: "anthropic/claude-3-5-haiku-latest",
    provider: "anthropic",
    apiKey: "sk-ant-test-key",
  },
  google: {
    id: "google/gemini-2.5-flash-preview",
    provider: "google",
    apiKey: "test-google-key",
  },
};

/**
 * Mock tool results
 */
export const mockToolResults = {
  read: {
    ok: true,
    content: mockFiles["README.md"],
  },
  write: {
    ok: true,
  },
  edit: {
    ok: true,
    diff: "- Line 1\n+ Modified Line 1",
  },
  bash: {
    ok: true,
    stdout: "Hello, World!",
    stderr: "",
    exitCode: 0,
  },
  grep: {
    ok: true,
    matches: [
      { file: "test.ts", line: 1, content: "test" },
      { file: "test.ts", line: 5, content: "test" },
    ],
  },
  glob: {
    ok: true,
    files: ["test.ts", "test.js", "README.md"],
  },
  error: {
    ok: false,
    error: "Test error message",
  },
};

/**
 * Mock tool arguments
 */
export const mockToolArgs = {
  read: {
    path: "README.md",
  },
  write: {
    path: "test.txt",
    content: "Test content",
  },
  edit: {
    path: "test.txt",
    oldStr: "old",
    newStr: "new",
  },
  bash: {
    command: "echo 'Hello'",
  },
  grep: {
    pattern: "test",
    path: ".",
  },
  glob: {
    pattern: "*.ts",
    path: ".",
  },
};

/**
 * Test prompts
 */
export const testPrompts = {
  simple: "What is 2 + 2?",
  complex: "Explain quantum computing in simple terms.",
  codeRequest: "Write a function that reverses a string in TypeScript.",
  fileOperation: "Create a file called test.txt with content 'Hello World'",
  multiStep: "Create a directory structure with src, test, and docs folders",
  errorProne: "Read a file that doesn't exist",
};

/**
 * Test workspace structures
 */
export const testWorkspaces = {
  empty: {},
  minimal: {
    "package.json": mockFiles["package.json"],
  },
  standard: {
    "package.json": mockFiles["package.json"],
    "README.md": mockFiles["README.md"],
    ".gitignore": mockFiles[".gitignore"],
    "tsconfig.json": mockFiles["tsconfig.json"],
  },
  full: {
    "package.json": mockFiles["package.json"],
    "README.md": mockFiles["README.md"],
    ".gitignore": mockFiles[".gitignore"],
    "tsconfig.json": mockFiles["tsconfig.json"],
    "src/index.ts": mockFiles["src/index.ts"],
    "src/utils.ts": mockFiles["src/utils.ts"],
    ".env.example": mockFiles[".env.example"],
    "test/example.test.ts": mockFiles["test/example.test.ts"],
  },
};

/**
 * Mock callback implementations
 */
export const mockCallbacks: ChatCallbacks = {
  onUserMessage: jest.fn(),
  onAssistantMessage: jest.fn(),
  onToolCall: jest.fn(),
  onToolResult: jest.fn(),
  onError: jest.fn(),
  onSubagentStart: jest.fn(),
  onSubagentEnd: jest.fn(),
  onIteration: jest.fn(),
  onThinking: jest.fn(),
};

/**
 * Test errors
 */
export const testErrors = {
  fileNotFound: new Error("ENOENT: no such file or directory"),
  permissionDenied: new Error("EACCES: permission denied"),
  timeout: new Error("ETIMEDOUT: operation timed out"),
  network: new Error("ECONNRESET: connection reset"),
  validation: new Error("Validation error: invalid input"),
};

/**
 * Test constraints
 */
export const testConstraints = {
  maxIterations: 5,
  maxToolCalls: 10,
  maxParallelTools: 3,
  timeoutMs: 30000,
  maxSubagentDepth: 2,
};

/**
 * Mock session data
 */
export const mockSessions = {
  new: {
    id: "session-new",
    messages: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  },
  withHistory: {
    id: "session-history",
    messages: [
      { role: "user", content: "Hello" },
      { role: "assistant", content: "Hi there!" },
    ],
    createdAt: Date.now() - 60000,
    updatedAt: Date.now(),
  },
};

/**
 * Expected file paths for testing
 */
export const expectedPaths = {
  packageJson: "package.json",
  readme: "README.md",
  srcIndex: "src/index.ts",
  tsconfig: "tsconfig.json",
  gitignore: ".gitignore",
};

/**
 * Tool names for filtering
 */
export const toolNames = {
  file: ["read", "write", "edit"],
  search: ["grep", "glob"],
  system: ["bash"],
  agents: ["subagent"],
} as const;

/**
 * Type guards for testing
 */
export function isToolResult(value: any): value is { ok: boolean } {
  return value && typeof value === "object" && "ok" in value;
}

export function isErrorResponse(value: any): value is { ok: false; error: string } {
  return isToolResult(value) && !value.ok && "error" in value;
}
