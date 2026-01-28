import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

type CoveConfig = {
  defaultModelId?: string;
};

let configDirGetter: (() => string) | null = null;

export function setConfigDir(getConfigDir: () => string): void {
  configDirGetter = getConfigDir;
}

function getConfigDir(): string {
  if (!configDirGetter) throw new Error("Config dir not set. Call setConfigDir() first.");
  const dir = configDirGetter();
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  return dir;
}

function getConfigPath(): string {
  return join(getConfigDir(), "config.json");
}

export function loadConfig(): CoveConfig {
  const p = getConfigPath();
  if (!existsSync(p)) return {};
  try {
    return JSON.parse(readFileSync(p, "utf-8")) as CoveConfig;
  } catch {
    return {};
  }
}

export function saveConfig(next: CoveConfig): void {
  const p = getConfigPath();
  writeFileSync(p, JSON.stringify(next, null, 2));
}

export function getDefaultModelPreference(): string | null {
  return loadConfig().defaultModelId ?? null;
}

export function setDefaultModelPreference(modelId: string): void {
  const cfg = loadConfig();
  cfg.defaultModelId = modelId;
  saveConfig(cfg);
}
