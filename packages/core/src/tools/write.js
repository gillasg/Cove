import { validatePath } from "./workspace-guard";
const CONTEXT_LINES = 2;
function generateDiff(oldContent, newContent, filePath) {
    const oldLines = oldContent.split("\n");
    const newLines = newContent.split("\n");
    const diffLines = [];
    let firstDiff = 0;
    while (firstDiff < oldLines.length &&
        firstDiff < newLines.length &&
        oldLines[firstDiff] === newLines[firstDiff]) {
        firstDiff++;
    }
    let oldEnd = oldLines.length - 1;
    let newEnd = newLines.length - 1;
    while (oldEnd > firstDiff && newEnd > firstDiff && oldLines[oldEnd] === newLines[newEnd]) {
        oldEnd--;
        newEnd--;
    }
    const contextStart = Math.max(0, firstDiff - CONTEXT_LINES);
    for (let i = contextStart; i < firstDiff; i++) {
        diffLines.push({
            type: "context",
            content: oldLines[i] ?? "",
            oldLineNumber: i + 1,
            newLineNumber: i + 1,
        });
    }
    for (let i = firstDiff; i <= oldEnd; i++) {
        diffLines.push({
            type: "removed",
            content: oldLines[i] ?? "",
            oldLineNumber: i + 1,
        });
    }
    for (let i = firstDiff; i <= newEnd; i++) {
        diffLines.push({
            type: "added",
            content: newLines[i] ?? "",
            newLineNumber: i + 1,
        });
    }
    const contextEnd = Math.min(oldLines.length - 1, oldEnd + CONTEXT_LINES);
    for (let i = oldEnd + 1; i <= contextEnd; i++) {
        const newLineNum = i + (newEnd - oldEnd);
        diffLines.push({
            type: "context",
            content: oldLines[i] ?? "",
            oldLineNumber: i + 1,
            newLineNumber: newLineNum + 1,
        });
    }
    const totalChanges = diffLines.filter((l) => l.type !== "context").length;
    return {
        filePath,
        lines: diffLines,
        totalChanges,
    };
}
export const writeTool = {
    name: "write",
    description: "Write a file by overwriting its full contents. This is a legacy alias; prefer edit/apply_patch when possible.",
    inputSchema: {
        type: "object",
        properties: {
            path: { type: "string", description: "File path (relative or absolute)" },
            content: { type: "string", description: "Full file contents" },
        },
        required: ["path", "content"],
    },
    async execute(input, ctx) {
        const { content } = input;
        const validation = validatePath(input.path, ctx);
        if (!validation.valid)
            return validation.error;
        const path = validation.resolved;
        const relativePath = input.path.startsWith("/") ? path : input.path;
        const file = Bun.file(path);
        const exists = await file.exists();
        const oldContent = exists ? await file.text() : "";
        await Bun.write(path, content);
        const diff = generateDiff(oldContent, content, relativePath);
        return {
            ok: true,
            output: exists ? `Wrote ${relativePath}` : `Created ${relativePath}`,
            diff,
        };
    },
};
