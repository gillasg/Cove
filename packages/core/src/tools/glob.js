import { Glob } from "bun";
const IGNORE_DIRS = new Set(["node_modules", ".git", ".hg", ".svn", "dist", "build"]);
export const globTool = {
    name: "glob",
    description: "Find files matching a glob pattern. Returns list of matching file paths.",
    inputSchema: {
        type: "object",
        properties: {
            pattern: { type: "string", description: "Glob pattern (e.g. '**/*.ts')" },
        },
        required: ["pattern"],
    },
    concurrency: "parallel", // Read-only, safe to run concurrently
    async execute(input, ctx) {
        const pattern = input.pattern;
        // Use workspace as base directory if set
        const baseDir = ctx.workspace ?? ctx.cwd;
        try {
            const glob = new Glob(pattern);
            const matches = [];
            for await (const file of glob.scan({ cwd: baseDir, onlyFiles: true })) {
                const parts = file.split("/");
                if (parts.some((p) => IGNORE_DIRS.has(p)))
                    continue;
                matches.push(file);
                if (matches.length >= 500)
                    break;
            }
            if (matches.length === 0)
                return { ok: true, output: "No files found matching pattern." };
            return { ok: true, output: matches.join("\n") };
        }
        catch (e) {
            const err = e;
            return { ok: false, error: `Glob failed: ${err.message}` };
        }
    },
};
