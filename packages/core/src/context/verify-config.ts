/**
 * Auto-Verify Configuration (Phase 4.1)
 * Detects and stores verification commands from the project.
 */

import { join, basename } from "path";
import { existsSync, readFileSync } from "fs";

export interface VerifyConfig {
  /** Typecheck command (e.g., "bun run typecheck") */
  typecheck?: string;
  /** Test command (e.g., "bun test") */
  test?: string;
  /** Lint command (e.g., "bun run lint") */
  lint?: string;
  /** Build command (e.g., "bun run build") */
  build?: string;
  /** Whether to automatically run verification after edits */
  autoRun?: boolean;
  /** Detected package manager */
  packageManager: "npm" | "yarn" | "pnpm" | "bun" | "unknown";
}

/**
 * Detect package manager from lockfiles.
 */
function detectPackageManager(workspace: string): VerifyConfig["packageManager"] {
  if (existsSync(join(workspace, "bun.lock")) || existsSync(join(workspace, "bun.lockb"))) {
    return "bun";
  }
  if (existsSync(join(workspace, "pnpm-lock.yaml"))) {
    return "pnpm";
  }
  if (existsSync(join(workspace, "yarn.lock"))) {
    return "yarn";
  }
  if (existsSync(join(workspace, "package-lock.json"))) {
    return "npm";
  }
  return "unknown";
}

/**
 * Detect verification commands from package.json and project files.
 */
export async function detectVerifyConfig(workspace: string): Promise<VerifyConfig> {
  const pm = detectPackageManager(workspace);
  const prefix = pm === "unknown" ? "npm run" : `${pm} run`;

  const config: VerifyConfig = {
    packageManager: pm,
  };

  // Check package.json scripts
  const pkgPath = join(workspace, "package.json");
  if (existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(readFileSync(pkgPath, "utf-8"));
      const scripts = pkg.scripts || {};

      // Typecheck
      if (scripts.typecheck) {
        config.typecheck = `${prefix} typecheck`;
      } else if (scripts["type-check"]) {
        config.typecheck = `${prefix} type-check`;
      } else if (scripts.check) {
        config.typecheck = `${prefix} check`;
      } else if (existsSync(join(workspace, "tsconfig.json"))) {
        config.typecheck = "npx tsc --noEmit";
      }

      // Test
      if (scripts.test) {
        config.test = `${prefix} test`;
      }

      // Lint
      if (scripts.lint) {
        config.lint = `${prefix} lint`;
      } else if (existsSync(join(workspace, ".eslintrc.json")) || existsSync(join(workspace, "eslint.config.js"))) {
        config.lint = "npx eslint .";
      }

      // Build
      if (scripts.build) {
        config.build = `${prefix} build`;
      }
    } catch {
      // ignore
    }
  }

  // Check for Cargo.toml (Rust)
  if (existsSync(join(workspace, "Cargo.toml"))) {
    config.typecheck = "cargo check";
    config.test = "cargo test";
    config.build = "cargo build";
  }

  // Check for go.mod (Go)
  if (existsSync(join(workspace, "go.mod"))) {
    config.typecheck = "go build ./...";
    config.test = "go test ./...";
  }

  // Check for pyproject.toml (Python)
  if (existsSync(join(workspace, "pyproject.toml"))) {
    config.typecheck = "mypy .";
    config.test = "pytest";
    config.lint = "ruff check .";
  }

  return config;
}

/**
 * Parse AGENTS.md for verification commands.
 */
export function parseAgentsMdForVerify(agentsMdContent: string): Partial<VerifyConfig> {
  const config: Partial<VerifyConfig> = {};

  // Look for command patterns
  const patterns = [
    { key: "typecheck", patterns: [/typecheck[:\s]+`([^`]+)`/i, /type.?check command[:\s]+`([^`]+)`/i] },
    { key: "test", patterns: [/test[:\s]+`([^`]+)`/i, /test command[:\s]+`([^`]+)`/i] },
    { key: "lint", patterns: [/lint[:\s]+`([^`]+)`/i, /lint command[:\s]+`([^`]+)`/i] },
    { key: "build", patterns: [/build[:\s]+`([^`]+)`/i, /build command[:\s]+`([^`]+)`/i] },
  ];

  for (const { key, patterns: pats } of patterns) {
    for (const pattern of pats) {
      const match = agentsMdContent.match(pattern);
      if (match) {
        (config as any)[key] = match[1];
        break;
      }
    }
  }

  return config;
}

/**
 * Get the primary verification command to run after edits.
 */
export function getPrimaryVerifyCommand(config: VerifyConfig): string | undefined {
  // Priority: typecheck > lint > build
  return config.typecheck || config.lint || config.build;
}

/**
 * Format verify config for display.
 */
export function formatVerifyConfig(config: VerifyConfig): string {
  const lines: string[] = [];

  if (config.typecheck) lines.push(`Typecheck: \`${config.typecheck}\``);
  if (config.test) lines.push(`Test: \`${config.test}\``);
  if (config.lint) lines.push(`Lint: \`${config.lint}\``);
  if (config.build) lines.push(`Build: \`${config.build}\``);

  return lines.join("\n");
}
