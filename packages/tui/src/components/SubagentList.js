import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect, memo } from "react";
import { TextAttributes } from "@opentui/core";
import { theme, SPINNER_FRAMES } from "../theme";
function formatDuration(ms) {
    return (ms / 1000).toFixed(1) + "s";
}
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
function getStatusIcon(isRunning, failed) {
    if (isRunning)
        return ""; // Will use spinner
    if (failed)
        return "○";
    return "●";
}
export function SubagentList({ subagents, selectedId, onSelect: _onSelect }) {
    if (subagents.length === 0)
        return null;
    return (_jsxs("box", { flexDirection: "column", borderStyle: "single", border: ["bottom"], borderColor: theme.border, paddingLeft: 1, paddingRight: 1, paddingTop: 1, paddingBottom: 1, children: [_jsx("box", { marginBottom: 1, children: _jsx("text", { fg: theme.textMuted, attributes: TextAttributes.BOLD, children: "SUBAGENTS" }) }), subagents.map((subagent) => {
                const isSelected = subagent.id === selectedId;
                const truncatedDesc = subagent.description.length > 35
                    ? subagent.description.slice(0, 32) + "..."
                    : subagent.description;
                const durationText = subagent.duration !== undefined
                    ? ` ${formatDuration(subagent.duration)}`
                    : "";
                return (_jsxs("box", { children: [_jsx("text", { fg: isSelected ? theme.primary : theme.textTertiary, children: isSelected ? "▸ " : "  " }), subagent.isRunning ? (_jsx(BrailleSpinner, {})) : (_jsxs("text", { fg: theme.textMuted, children: [getStatusIcon(subagent.isRunning, subagent.failed), " "] })), _jsxs("text", { fg: isSelected ? theme.text : theme.textMuted, attributes: isSelected ? TextAttributes.BOLD : TextAttributes.NONE, children: [subagent.isRunning ? " " : "", truncatedDesc] }), _jsx("text", { fg: theme.textTertiary, children: durationText })] }, subagent.id));
            })] }));
}
