/**
 * Self-Improvement Loop type definitions
 */
export const DEFAULT_GUARDRAILS = {
    maxDiffLines: 500,
    maxFilesChanged: 10,
    requireTypecheck: true,
    forbiddenPaths: ["node_modules", ".git", "package-lock.json", "bun.lock"],
    allowSelfModify: false,
};
