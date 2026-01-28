import React from "react";
import { syntaxStyle, theme } from "../theme";
import { TreeSitterClient, addDefaultParsers } from "@opentui/core";
import type { DiffInfo, DiffLine } from "@cove/core";
import type { DiffProps } from "@opentui/react";
import { createRequire } from "module";
import { existsSync } from "fs";
import { join } from "path";

let treeSitterClient: TreeSitterClient | null = null;

function resolveTreeSitterWorkerPath(): string | URL | undefined {
  try {
    // Most robust: resolve from the installed @opentui/core package.
    const req = createRequire(import.meta.url);
    return req.resolve("@opentui/core/parser.worker.js");
  } catch {
    // Fallback for dev: monorepo root node_modules.
    const candidate = join(process.cwd(), "node_modules/@opentui/core/parser.worker.js");
    if (existsSync(candidate)) return candidate;
    return undefined;
  }
}

function getTreeSitterClient(): TreeSitterClient {
  if (treeSitterClient) return treeSitterClient;

  const dataPath = process.env.COVE_TREE_SITTER_DATA_PATH || "/tmp/cove-tree-sitter";
  const workerPath = resolveTreeSitterWorkerPath();
  treeSitterClient = new TreeSitterClient({
    dataPath,
    ...(workerPath ? { workerPath } : {}),
  });
  // Ensure the default parsers are registered.
  // (Call is a no-op unless you pass overrides, but it also ensures the module
  // is loaded and DEFAULT_PARSERS is initialized.)
  addDefaultParsers([]);
  // Initialize asynchronously; DiffRenderable will request highlights when ready.
  void treeSitterClient.initialize();
  return treeSitterClient;
}

interface DiffViewerProps {
  diff: DiffInfo;
  showHeader?: boolean;
  mode?: "mini" | "full";
  framed?: boolean;
}

/**
 * Convert DiffLine[] back to unified diff format for OpenTUI's <diff> component
 */
function toUnifiedDiff(info: DiffInfo): string {
  const lines: string[] = [];
  
  // Generate unified diff header
  lines.push(`--- a/${info.filePath}`);
  lines.push(`+++ b/${info.filePath}`);
  
  // Group lines into hunks
  const hunks = groupIntoHunks(info.lines);
  
  for (const hunk of hunks) {
    // Calculate hunk header
    const oldStart = hunk.find(l => l.oldLineNumber)?.oldLineNumber ?? 1;
    const newStart = hunk.find(l => l.newLineNumber)?.newLineNumber ?? 1;
    const oldCount = hunk.filter(l => l.type !== "added").length;
    const newCount = hunk.filter(l => l.type !== "removed").length;
    
    lines.push(`@@ -${oldStart},${oldCount} +${newStart},${newCount} @@`);
    
    // Add lines with prefixes
    for (const line of hunk) {
      const prefix = line.type === "added" ? "+" : line.type === "removed" ? "-" : " ";
      lines.push(`${prefix}${line.content}`);
    }
  }
  
  return lines.join("\n");
}

/**
 * Group diff lines into hunks (contiguous sections)
 */
function groupIntoHunks(lines: DiffLine[]): DiffLine[][] {
  if (lines.length === 0) return [];
  
  // For now, treat all lines as one hunk since our diff generator
  // already provides contextual slices
  return [lines];
}

/**
 * Get file extension for syntax highlighting
 */
function getFiletype(filePath: string): string | undefined {
  const ext = filePath.split(".").pop()?.toLowerCase();
  // Note: OpenTUI only ships some default parsers (js/ts/markdown/zig).
  // For other extensions we return undefined (no syntax highlight).
  const typeMap: Record<string, string | undefined> = {
    ts: "typescript",
    // OpenTUI ships a TypeScript parser, but not a dedicated TSX parser.
    // Use TypeScript highlighting for TSX so we at least get colors.
    tsx: "typescript",
    js: "javascript",
    // OpenTUI ships a JavaScript parser, but not a dedicated JSX parser.
    jsx: "javascript",
    md: "markdown",
    py: "python",
    rs: "rust",
    go: "go",
    sh: "bash",
    bash: "bash",
    zsh: "zsh",
    yaml: "yaml",
    yml: "yaml",
    toml: "toml",
    css: "css",
    scss: "scss",
    html: "html",
    xml: "xml",
    sql: "sql",
    rb: "ruby",
    java: "java",
    kt: "kotlin",
    swift: "swift",
    c: "c",
    cpp: "cpp",
    h: "c",
    hpp: "cpp",
  };
  if (!ext) return undefined;
  const ft = typeMap[ext];
  return ft || undefined;
}

export function DiffViewer({ diff, showHeader = true, mode = "full", framed = true }: DiffViewerProps) {
  if (!diff.lines || diff.lines.length === 0) {
    return null;
  }

  const MINI_MAX_LINES = 14;
  const effectiveDiff: DiffInfo =
    mode === "mini" && diff.lines.length > MINI_MAX_LINES
      ? {
          ...diff,
          lines: [
            ...diff.lines.slice(0, MINI_MAX_LINES),
            { type: "context", content: "... (diff truncated)  Ctrl+Y to expand" },
          ],
        }
      : diff;

  const unifiedDiff = toUnifiedDiff(effectiveDiff);
  const filetype = getFiletype(effectiveDiff.filePath);
  
  // Stats
  const added = diff.lines.filter(l => l.type === "added").length;
  const removed = diff.lines.filter(l => l.type === "removed").length;

  const content = (
    <box flexDirection="column" backgroundColor={framed ? undefined : theme.bgDiff} paddingLeft={framed ? 0 : 1}>
      {/* File header */}
      {showHeader && effectiveDiff.filePath && (
        <box marginBottom={0}>
          <text fg={theme.border}>{"─── "}</text>
          <text fg={theme.secondary}>{effectiveDiff.filePath}</text>
          <text fg={theme.border}>{" ───"}</text>
          {mode === "mini" && (
            <text fg={theme.textMuted}> {`(+${added} -${removed})`}</text>
          )}
        </box>
      )}
      
      {/* Diff content using OpenTUI's diff component */}
      <diff
        diff={unifiedDiff}
        view="split"
        showLineNumbers={false}
        filetype={filetype}
        syntaxStyle={syntaxStyle}
        treeSitterClient={getTreeSitterClient()}
        addedBg="#0a1a0a"
        removedBg="#1a0a0a"
        addedSignColor="#4a6a4a"
        removedSignColor="#6a4a4a"
        lineNumberFg={theme.textMuted}
        fg={theme.text}
        wrapMode="none"
      />
    </box>
  );

  if (!framed) return content;

  return (
    <box
      flexDirection="column"
      marginLeft={1}
      marginTop={1}
      borderStyle="single"
      borderColor={theme.borderCard}
      paddingLeft={1}
      paddingRight={1}
      paddingTop={1}
      paddingBottom={1}
      backgroundColor={theme.bgDiff}
    >
      {content}
    </box>
  );
}
