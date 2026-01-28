import { bashTool } from "./bash";
import { editTool } from "./edit";
import { globTool } from "./glob";
import { grepTool } from "./grep";
import { readTool } from "./read";
import { subagentTool } from "./subagent";
import { writeTool } from "./write";
// Keep ordering in sync with packages/cove/src/config.ts DEFAULT_TOOLS.
export const tools = [
    readTool,
    writeTool,
    editTool,
    bashTool,
    grepTool,
    globTool,
    subagentTool,
];
export function getToolByName(name) {
    return tools.find((t) => t.name === name);
}
export function getToolDeclarations() {
    return tools.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema }));
}
