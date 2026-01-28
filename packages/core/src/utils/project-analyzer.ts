import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export type PackageManager = "bun" | "npm" | "pnpm" | "yarn" | null;

export interface ProjectInfo {
  root: string;
  packageManager: PackageManager;
  packageJson?: {
    name?: string;
    scripts?: Record<string, string>;
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
}

export function analyzeProject(root: string = process.cwd()): ProjectInfo {
  const info: ProjectInfo = { root, packageManager: null };

  try {
    const pkgPath = join(root, "package.json");
    if (existsSync(pkgPath)) {
      info.packageJson = JSON.parse(readFileSync(pkgPath, "utf-8"));
    }
  } catch {
    // ignore
  }

  if (existsSync(join(root, "bun.lock")) || existsSync(join(root, "bun.lockb"))) info.packageManager = "bun";
  else if (existsSync(join(root, "pnpm-lock.yaml"))) info.packageManager = "pnpm";
  else if (existsSync(join(root, "yarn.lock"))) info.packageManager = "yarn";
  else if (existsSync(join(root, "package-lock.json"))) info.packageManager = "npm";

  return info;
}

export async function formatFile(_path: string): Promise<{ formatted: boolean }> {
  // Keep it minimal: formatting is a nice-to-have. Don't fail edits.
  return { formatted: false };
}
