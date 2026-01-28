/**
 * Workspace isolation utilities
 * Ensures file operations stay within the specified workspace directory.
 */

import { resolve, relative, isAbsolute } from "node:path";
import type { ToolContext, ToolResult } from "./types";

/**
 * Validates that a path is within the workspace boundary.
 * Returns the resolved absolute path if valid, or an error result if not.
 */
export function validatePath(
  path: string,
  ctx: ToolContext
): { valid: true; resolved: string } | { valid: false; error: ToolResult } {
  if (!ctx.workspace) {
    // No workspace restriction, allow all paths
    const resolved = isAbsolute(path) ? path : resolve(ctx.cwd, path);
    return { valid: true, resolved };
  }

  const workspaceDir = resolve(ctx.workspace);
  // When workspace is set, resolve relative paths from workspace, not cwd
  const resolved = isAbsolute(path) ? path : resolve(workspaceDir, path);
  const rel = relative(workspaceDir, resolved);

  // Check if path escapes workspace (starts with ".." or is absolute)
  if (rel.startsWith("..") || isAbsolute(rel)) {
    return {
      valid: false,
      error: {
        ok: false,
        error: `Path "${path}" is outside the allowed workspace "${workspaceDir}"`,
      },
    };
  }

  return { valid: true, resolved };
}

/**
 * Validates multiple paths at once.
 */
export function validatePaths(
  paths: string[],
  ctx: ToolContext
): { valid: true; resolved: string[] } | { valid: false; error: ToolResult } {
  const resolved: string[] = [];
  for (const path of paths) {
    const result = validatePath(path, ctx);
    if (!result.valid) {
      return result;
    }
    resolved.push(result.resolved);
  }
  return { valid: true, resolved };
}
