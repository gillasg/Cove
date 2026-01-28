import { existsSync, readFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { tools, type Tool } from "@cove/core";

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROMPTS_DIR = join(__dirname, "..", "prompts");

export interface Variant {
  tools: string[];
  prompt: string;
}

interface VariantsConfig {
  [name: string]: {
    tools: string[];
    prompt: string;
  };
}

export const DEFAULT_MODEL = "glm-4.7";

function loadPromptFromDir(name: string): string {
  const path = join(PROMPTS_DIR, `${name}.md`);
  if (existsSync(path)) {
    return readFileSync(path, "utf-8");
  }
  throw new Error(`Prompt file not found: ${path}`);
}

export const PLAN_MODE_PROMPT = loadPromptFromDir("plan-mode");
export const SUBAGENT_PROMPT = loadPromptFromDir("subagent");

// Keep this in sync with `packages/core/src/tools/index.ts`.
export const DEFAULT_TOOLS = [
  "read",
  "write",
  "edit",
  "bash",
  "grep",
  "glob",
  "subagent",
];

export const DEFAULT_PROMPT = loadPromptFromDir("default");

function loadVariantsConfig(): VariantsConfig | null {
  const paths = [
    join(process.cwd(), "variants.json"),
    join(homedir(), ".cove", "variants.json"),
  ];

  for (const p of paths) {
    if (existsSync(p)) {
      try {
        return JSON.parse(readFileSync(p, "utf-8"));
      } catch {
        // ignore
      }
    }
  }
  return null;
}

function loadPromptFile(path: string): string | null {
  const resolved = path.startsWith("~") 
    ? join(homedir(), path.slice(1)) 
    : resolve(process.cwd(), path);
  
  if (existsSync(resolved)) {
    try {
      return readFileSync(resolved, "utf-8");
    } catch {
      // ignore
    }
  }
  return null;
}

export function loadVariant(name?: string): Variant {
  const config = loadVariantsConfig();
  const variantName = name ?? "default";
  
  if (!config || !config[variantName]) {
    return {
      tools: DEFAULT_TOOLS,
      prompt: DEFAULT_PROMPT,
    };
  }

  const v = config[variantName];
  const prompt = loadPromptFile(v.prompt) ?? DEFAULT_PROMPT;
  
  return {
    tools: v.tools,
    prompt,
  };
}

export function listVariants(): string[] {
  const config = loadVariantsConfig();
  return config ? Object.keys(config) : ["default"];
}

export function getDefaultTools(): Tool[] {
  return tools;
}

export function getDefaultModel(): string {
  return DEFAULT_MODEL;
}
