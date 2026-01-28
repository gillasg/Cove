import type { Tool } from "./types";

import { bashTool } from "./bash";
import { editTool } from "./edit";
import { globTool } from "./glob";
import { grepTool } from "./grep";
import { readTool } from "./read";
import { subagentTool } from "./subagent";
import { writeTool } from "./write";

// Keep ordering in sync with packages/cove/src/config.ts DEFAULT_TOOLS.
export const tools: Tool[] = [
  // File operations
  readTool,
  writeTool,
  editTool,
  
  // Shell
  bashTool,
  
  // Search
  grepTool,
  globTool,
  
  // Agents
  subagentTool,
];

export function getToolByName(name: string): Tool | undefined {
  return tools.find((t) => t.name === name);
}

export function getToolDeclarations(): Array<{ name: string; description: string; inputSchema: Tool["inputSchema"] }> {
  return tools.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema }));
}
