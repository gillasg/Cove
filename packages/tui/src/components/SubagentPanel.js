import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect, memo } from "react";
import { theme, SPINNER_FRAMES } from "../theme";
const BrailleSpinner = memo(function BrailleSpinner() {
    const [frame, setFrame] = useState(0);
    useEffect(() => {
        const interval = setInterval(() => {
            setFrame((f) => (f + 1) % SPINNER_FRAMES.length);
        }, 80);
        return () => clearInterval(interval);
    }, []);
    return _jsx("text", { fg: theme.textMuted, children: SPINNER_FRAMES[frame] });
});
function formatDuration(ms) {
    return (ms / 1000).toFixed(1) + "s";
}
function formatToolDisplay(tool) {
    const { name, args } = tool;
    if (!args)
        return name;
    switch (name) {
        case "bash": {
            const cmd = args.command;
            return `$ ${cmd?.length > 40 ? cmd.slice(0, 40) + "..." : cmd}`;
        }
        case "read":
            return `Read ${args.path}`;
        case "edit":
            return `Edit ${args.path}`;
        case "write":
            return `Write ${args.path}`;
        case "glob":
            return `Glob ${args.pattern}`;
        case "grep":
            return `Grep "${args.pattern}" ${args.path || "."}`;
        default: {
            const firstParam = Object.entries(args).find(([k]) => ["path", "pattern", "command", "query", "url"].includes(k));
            if (firstParam) {
                const val = String(firstParam[1]);
                return `${name} ${val.length > 30 ? val.slice(0, 30) + "..." : val}`;
            }
            return name;
        }
    }
}
export function SubagentPanel({ description, tools, isRunning, isCollapsed, onToggle: _onToggle, duration, onClick: _onClick, isSelected, compact: _compact = true, }) {
    const truncatedDesc = description.length > 40
        ? description.slice(0, 37) + "..."
        : description;
    const borderColor = isSelected ? theme.borderFocus : theme.panelSeparator;
    const opsText = `[${tools.length} ops]`;
    const durationText = duration !== undefined ? formatDuration(duration) : "";
    // Status: ◎ running, ● done, ○ idle (all monochrome)
    const statusIcon = isRunning ? "◎" : tools.length > 0 ? "●" : "○";
    // Finished + collapsed: single compact line
    if (!isRunning && isCollapsed) {
        return (_jsxs("box", { borderStyle: "single", border: ["left"], borderColor: borderColor, paddingLeft: 1, children: [_jsxs("text", { fg: theme.textMuted, children: [statusIcon, " "] }), _jsx("text", { fg: theme.textMuted, children: truncatedDesc }), _jsxs("text", { fg: theme.textTertiary, children: [" ", opsText] }), durationText && _jsxs("text", { fg: theme.textTertiary, children: [" ", durationText] })] }));
    }
    // Expanded view
    if (!isCollapsed) {
        return (_jsxs("box", { flexDirection: "column", borderStyle: "single", border: ["left"], borderColor: borderColor, paddingLeft: 1, children: [_jsxs("box", { children: [isRunning ? _jsx(BrailleSpinner, {}) : _jsx("text", { fg: theme.textMuted, children: statusIcon }), _jsxs("text", { fg: theme.textMuted, children: [" ", truncatedDesc] }), _jsxs("text", { fg: theme.textTertiary, children: [" ", opsText] }), durationText && _jsxs("text", { fg: theme.textTertiary, children: [" ", durationText] })] }), tools.map((tool, idx) => {
                    const displayText = formatToolDisplay(tool);
                    const isInProgress = tool.success === undefined;
                    return (_jsxs("box", { paddingLeft: 1, children: [isInProgress ? (_jsx("text", { fg: theme.textMuted, children: "\u25CE" })) : (_jsx("text", { fg: theme.textMuted, children: tool.success ? "●" : "○" })), _jsxs("text", { fg: theme.textTertiary, children: [" ", displayText] })] }, idx));
                })] }));
    }
    // Running + compact: show header + current tool
    const lastTool = tools.length > 0 ? tools[tools.length - 1] : null;
    const lastToolDisplay = lastTool ? formatToolDisplay(lastTool) : null;
    return (_jsxs("box", { flexDirection: "column", borderStyle: "single", border: ["left"], borderColor: borderColor, paddingLeft: 1, children: [_jsxs("box", { children: [_jsx(BrailleSpinner, {}), _jsxs("text", { fg: theme.textMuted, children: [" ", truncatedDesc] }), _jsxs("text", { fg: theme.textTertiary, children: [" ", opsText] })] }), lastToolDisplay && (_jsxs("box", { paddingLeft: 1, children: [_jsx("text", { fg: theme.textMuted, children: "\u25CE" }), _jsxs("text", { fg: theme.textTertiary, children: [" ", lastToolDisplay] })] }))] }));
}
