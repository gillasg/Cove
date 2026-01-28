import { resolve } from "node:path";

export class Permissions {
  /**
   * Minimal workspace guard.
   * Returns true if `candidatePath` is within `workspaceRoot`.
   */
  static isPathInsideWorkspace(candidatePath: string, workspaceRoot: string): boolean {
    const root = resolve(workspaceRoot);
    const p = resolve(candidatePath);
    return p === root || p.startsWith(root + "/");
  }
}
