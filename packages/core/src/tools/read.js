import { validatePath } from "./workspace-guard";
export const readTool = {
    name: "read",
    description: "Read the contents of a file at the given path.",
    inputSchema: {
        type: "object",
        properties: {
            path: { type: "string", description: "File path (relative or absolute)" },
        },
        required: ["path"],
    },
    concurrency: "parallel", // Read-only, safe to run concurrently
    async execute(input, ctx) {
        const validation = validatePath(input.path, ctx);
        if (!validation.valid)
            return validation.error;
        try {
            const content = await Bun.file(validation.resolved).text();
            return { ok: true, output: content };
        }
        catch (e) {
            const err = e;
            return { ok: false, error: `Failed to read file: ${err.message}` };
        }
    },
};
