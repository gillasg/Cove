import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useMemo } from "react";
import { Message } from "./Message";
export function Chat({ messages, toolDrafts, collapseAllDiffs, collapseAllThinking, collapseAllSubagents, collapsedThinkingIds, collapsedDiffIds, collapsedSubagentIds, onToggleThinking, onToggleDiff, onToggleSubagent, selectedSubagentId, onSubagentSelect, }) {
    const showToolDrafts = useMemo(() => toolDrafts && toolDrafts.length > 0, [toolDrafts]);
    const renderedToolDrafts = useMemo(() => toolDrafts?.map((t) => (_jsx(Message, { role: "tool", content: t.name || "tool", toolName: t.name, toolArgsText: t.argsText }, `tool-draft-${t.index}`))), [toolDrafts]);
    // Compute effective collapsed state for each message
    const isThinkingCollapsed = (id) => {
        const individualToggled = collapsedThinkingIds?.has(id) ?? false;
        return collapseAllThinking ? !individualToggled : individualToggled;
    };
    const isDiffCollapsed = (id) => {
        const individualToggled = collapsedDiffIds?.has(id) ?? false;
        return collapseAllDiffs ? !individualToggled : individualToggled;
    };
    const isSubagentCollapsed = (id) => {
        const individualToggled = collapsedSubagentIds?.has(id) ?? false;
        return collapseAllSubagents ? !individualToggled : individualToggled;
    };
    return (_jsxs("box", { flexDirection: "column", flexGrow: 1, flexShrink: 1, minHeight: 0, paddingLeft: 1, paddingRight: 1, children: [_jsx("scrollbox", { flexGrow: 1, flexShrink: 1, minHeight: 0, scrollY: true, stickyScroll: true, stickyStart: "bottom", children: messages.map((msg, i) => {
                    const isCompact = msg.role === "tool" || msg.role === "thinking";
                    const nextMsg = messages[i + 1];
                    const nextIsThinking = nextMsg?.role === "thinking";
                    const noMargin = i === messages.length - 1 || isCompact || nextIsThinking;
                    return (_jsx("box", { flexDirection: "column", marginBottom: noMargin ? 0 : 1, children: _jsx(Message, { ...msg, collapseThinking: isThinkingCollapsed(msg.id), collapseDiff: isDiffCollapsed(msg.id), collapseSubagent: isSubagentCollapsed(msg.id), onToggleThinking: onToggleThinking ? () => onToggleThinking(msg.id) : undefined, onToggleDiff: onToggleDiff ? () => onToggleDiff(msg.id) : undefined, onToggleSubagent: onToggleSubagent ? () => onToggleSubagent(msg.id) : undefined, isSelected: msg.subagentId === selectedSubagentId, onSelect: msg.subagentId && onSubagentSelect ? () => onSubagentSelect(msg.subagentId) : undefined }) }, msg.id));
                }) }), showToolDrafts && (_jsx("box", { flexDirection: "column", marginLeft: 1, minHeight: 1, children: renderedToolDrafts }))] }));
}
