import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { TextAttributes } from "@opentui/core";
import { theme } from "../theme";
export function SubagentDetail({ subagent }) {
    if (!subagent) {
        return (_jsx("box", { flexDirection: "column", borderStyle: "single", border: ["top"], borderColor: theme.border, paddingLeft: 1, paddingRight: 1, paddingTop: 1, paddingBottom: 1, justifyContent: "center", alignItems: "center", flexGrow: 1, children: _jsx("text", { fg: theme.textTertiary, children: "Ctrl+S to cycle subagents" }) }));
    }
    const statusText = subagent.isRunning
        ? "[running]"
        : subagent.failed
            ? "[failed]"
            : "[done]";
    return (_jsxs("box", { flexDirection: "column", borderStyle: "single", border: ["top"], borderColor: theme.border, flexGrow: 1, children: [_jsxs("box", { paddingLeft: 1, paddingRight: 1, paddingTop: 1, children: [_jsx("text", { fg: theme.text, attributes: TextAttributes.BOLD, children: subagent.description }), _jsxs("text", { fg: theme.textTertiary, children: [" ", statusText] })] }), _jsxs("scrollbox", { flexGrow: 1, scrollY: true, paddingLeft: 1, paddingRight: 1, paddingBottom: 1, children: [subagent.tools.length > 0 && (_jsxs("box", { flexDirection: "column", marginTop: 1, children: [_jsxs("text", { fg: theme.textTertiary, attributes: TextAttributes.BOLD, children: ["Tools (", subagent.tools.length, "):"] }), subagent.tools.map((tool, idx) => {
                                const statusIcon = tool.success === undefined ? "◎" : tool.success ? "●" : "○";
                                return (_jsx("text", { fg: theme.textMuted, children: `  ${statusIcon} ${tool.name}${tool.args ? ` ${tool.args}` : ""}` }, idx));
                            })] })), subagent.summary && (_jsxs("box", { flexDirection: "column", marginTop: 1, children: [_jsx("text", { fg: theme.textTertiary, attributes: TextAttributes.BOLD, children: "Summary:" }), _jsx("text", { fg: theme.textMuted, children: subagent.summary })] })), subagent.thinking && (_jsxs("box", { flexDirection: "column", marginTop: 1, children: [_jsx("text", { fg: theme.textTertiary, attributes: TextAttributes.BOLD, children: "Thinking:" }), _jsx("text", { fg: theme.textTertiary, children: subagent.thinking })] })), subagent.output && (_jsxs("box", { flexDirection: "column", marginTop: 1, children: [_jsx("text", { fg: theme.textTertiary, attributes: TextAttributes.BOLD, children: "Output:" }), _jsx("text", { fg: theme.textMuted, children: subagent.output })] }))] })] }));
}
