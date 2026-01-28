import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { memo, useState, useEffect } from "react";
import { TextAttributes } from "@opentui/core";
import { theme, SPINNER_FRAMES } from "../theme";
import { DiffViewer } from "./DiffViewer";
function formatArgsSnippet(argsText) {
    if (!argsText)
        return "";
    const compact = argsText.replace(/\s+/g, " ").trim();
    if (!compact)
        return "";
    return compact.length > 80 ? compact.slice(0, 77) + "..." : compact;
}
function formatToolArg(params) {
    if (!params)
        return "";
    const firstParam = Object.entries(params).find(([k]) => ["path", "pattern", "command", "query", "url"].includes(k));
    if (firstParam) {
        const val = String(firstParam[1]);
        return val.length > 60 ? val.slice(0, 57) + "..." : val;
    }
    return "";
}
function formatSubagentToolDisplay(tool) {
    const { name, args } = tool;
    if (!args)
        return name;
    switch (name) {
        case "bash": {
            const cmd = args.command;
            return `$ ${cmd?.length > 35 ? cmd.slice(0, 35) + "..." : cmd}`;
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
            return `Grep "${args.pattern}"`;
        default: {
            const firstParam = Object.entries(args).find(([k]) => ["path", "pattern", "command", "query", "url"].includes(k));
            if (firstParam) {
                const val = String(firstParam[1]);
                return `${name} ${val.length > 25 ? val.slice(0, 25) + "..." : val}`;
            }
            return name;
        }
    }
}
function formatDuration(ms) {
    return (ms / 1000).toFixed(1) + "s";
}
const SubagentSpinner = memo(function SubagentSpinner() {
    const [frame, setFrame] = useState(0);
    useEffect(() => {
        const interval = setInterval(() => {
            setFrame((f) => (f + 1) % SPINNER_FRAMES.length);
        }, 80);
        return () => clearInterval(interval);
    }, []);
    return _jsx("text", { fg: theme.warning, children: SPINNER_FRAMES[frame] });
});
export const Message = memo(function Message({ role, content, toolName, toolParams, toolArgsText, success, diff, collapseThinking, collapseDiff, collapseSubagent, onToggleThinking, onToggleDiff, onToggleSubagent, isStreaming, durationMs, subagentTools, subagentFailed, subagentSummary, isSelected, onSelect, }) {
    if (role === "thinking") {
        const caret = collapseThinking ? "▸" : "▾";
        return (_jsxs("box", { flexDirection: "column", marginLeft: 2, marginTop: 1, marginBottom: 1, children: [_jsx("box", { flexDirection: "row", onMouseDown: onToggleThinking, children: _jsxs("text", { fg: theme.textTertiary, children: ["Thinking", caret] }) }), !collapseThinking && (_jsxs("box", { flexDirection: "row", children: [_jsx("text", { fg: theme.textTertiary, children: "\u2502 " }), _jsx("text", { fg: theme.textTertiary, attributes: TextAttributes.ITALIC, children: content || "..." })] }))] }));
    }
    // Note: subagent role is no longer used - subagents are now rendered as tool messages
    // with toolName === "subagent" for unified display
    const isPending = role === "tool" && success === undefined;
    const [pulseState, setPulseState] = useState(false);
    useEffect(() => {
        if (!isPending)
            return;
        const interval = setInterval(() => {
            setPulseState((prev) => !prev);
        }, 400);
        return () => clearInterval(interval);
    }, [isPending]);
    if (role === "tool") {
        const name = toolName || content;
        // Special rendering for subagent tools
        if (name === "subagent") {
            const tools = subagentTools || [];
            const isRunning = isStreaming === true;
            const statusIcon = isRunning ? "" : subagentFailed ? "○" : "●";
            const statusColor = isRunning ? theme.warning : subagentFailed ? theme.error : "#5AC8B8";
            const description = toolParams?.description || "subagent";
            const opsText = `[${tools.length} ops]`;
            const durationText = durationMs !== undefined ? formatDuration(durationMs) : "";
            const caret = collapseSubagent ? "▸" : "▾";
            const maxVisibleTools = 8;
            const needsScroll = tools.length > maxVisibleTools;
            return (_jsxs("box", { flexDirection: "column", marginLeft: 4, children: [
                _jsxs("box", { flexDirection: "row", children: [
                    isRunning ? _jsx(SubagentSpinner, {}) : _jsx("text", { fg: statusColor, children: statusIcon }),
                    _jsx("text", { fg: theme.textMuted, children: " subagent: " }),
                    _jsx("text", { fg: theme.textMuted, children: description }),
                    _jsxs("text", { fg: theme.textTertiary, children: [" ", opsText] }),
                    durationText && _jsxs("text", { fg: theme.textTertiary, children: [" ", durationText] }),
                    _jsx("text", { fg: theme.textTertiary, children: " " }),
                    _jsx("box", { onMouseDown: onToggleSubagent, children: _jsxs("text", { fg: theme.textTertiary, children: [caret, " tools"] }) })
                ] }),
                !collapseSubagent && needsScroll ? (
                    _jsx("scrollbox", { height: maxVisibleTools, scrollY: true, marginLeft: 2, children: tools.map((tool, idx) => {
                        const displayText = formatSubagentToolDisplay(tool);
                        const isInProgress = tool.success === undefined;
                        return (_jsxs("box", { paddingLeft: 1, children: [
                            isInProgress ? _jsx("text", { fg: theme.textMuted, children: "◎" }) : _jsx("text", { fg: theme.textMuted, children: tool.success ? "●" : "○" }),
                            _jsxs("text", { fg: theme.textTertiary, children: [" ", displayText] })
                        ] }, idx));
                    }) })
                ) : !collapseSubagent && tools.map((tool, idx) => {
                    const displayText = formatSubagentToolDisplay(tool);
                    const isInProgress = tool.success === undefined;
                    return (_jsxs("box", { marginLeft: 2, paddingLeft: 1, children: [
                        isInProgress ? _jsx("text", { fg: theme.textMuted, children: "◎" }) : _jsx("text", { fg: theme.textMuted, children: tool.success ? "●" : "○" }),
                        _jsxs("text", { fg: theme.textTertiary, children: [" ", displayText] })
                    ] }, idx));
                })
            ] }));
        }
        const arg = formatToolArg(toolParams) || formatArgsSnippet(toolArgsText);
        let statusChar;
        let statusColor;
        if (success === undefined) {
            statusChar = pulseState ? "◯" : "◎";
            statusColor = theme.textMuted;
        }
        else if (success) {
            statusChar = "●";
            statusColor = "#5AC8B8"; // Slightly green cyan
        }
        else {
            statusChar = "○";
            statusColor = theme.error;
        }
        const showDiff = !!diff && diff.lines.length > 0;
        const diffMode = collapseDiff ? "mini" : "full";
        const diffCaret = collapseDiff ? "▸" : "▾";
        return (_jsxs("box", { flexDirection: "column", marginLeft: 4, children: [_jsxs("box", { flexDirection: "row", children: [_jsxs("text", { fg: statusColor, children: [statusChar, " "] }), _jsx("text", { fg: theme.textMuted, children: name }), arg && _jsxs("text", { fg: theme.textTertiary, children: [" ", arg] }), showDiff && (_jsx("box", { onMouseDown: onToggleDiff, children: _jsxs("text", { fg: theme.textTertiary, children: [" ", diffCaret] }) }))] }), showDiff && (_jsx("box", { marginLeft: 2, children: _jsx(DiffViewer, { diff: diff, showHeader: false, mode: diffMode, framed: false }) }))] }));
    }
    if (role === "user") {
        return (_jsx("box", { backgroundColor: theme.messageUserBg, borderStyle: "heavy", border: ["left"], borderColor: theme.borderUser, paddingLeft: 1, paddingRight: 1, paddingTop: 1, paddingBottom: 1, children: _jsx("text", { fg: theme.textPrimary, children: content }) }));
    }
    if (role === "assistant") {
        return (_jsx("box", { borderStyle: "single", border: ["left"], borderColor: theme.primaryDim, paddingLeft: 1, children: _jsx("text", { fg: theme.text, children: content }) }));
    }
    return (_jsxs("box", { flexDirection: "row", children: [_jsx("text", { fg: theme.text, children: "\u2502 " }), _jsx("text", { fg: theme.text, children: content })] }));
});
