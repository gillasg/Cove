import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { theme, SPINNER_FRAMES } from "../theme";
function formatTokens(tokens) {
    if (tokens >= 1_000_000)
        return `${(tokens / 1_000_000).toFixed(1)}m`;
    if (tokens >= 10_000)
        return `${Math.round(tokens / 1_000)}k`;
    if (tokens >= 1_000)
        return `${(tokens / 1_000).toFixed(1)}k`;
    return String(tokens);
}
export function StatusBar({ model, contextUsage, busy, busyLabel, collapseThinking, collapseDiffs, hasThinking, hasDiffs, }) {
    const modelName = model.split("/").at(-1) ?? model;
    const { used, limit } = contextUsage;
    const [frame, setFrame] = useState(0);
    useEffect(() => {
        if (!busy) {
            setFrame(0);
            return;
        }
        const id = setInterval(() => {
            setFrame((f) => (f + 1) % SPINNER_FRAMES.length);
        }, 80);
        return () => clearInterval(id);
    }, [busy]);
    return (_jsxs("box", { flexDirection: "row", justifyContent: "space-between", paddingLeft: 1, paddingRight: 1, flexShrink: 0, children: [_jsx("box", { flexDirection: "row", children: busy && (_jsxs(_Fragment, { children: [_jsx("text", { fg: theme.textMuted, children: SPINNER_FRAMES[frame] }), _jsxs("text", { fg: theme.textMuted, children: [" ", busyLabel ?? "Working"] })] })) }), _jsxs("box", { flexDirection: "row", children: [_jsx("text", { fg: theme.textMuted, children: "MODEL " }), _jsx("text", { fg: theme.text, children: modelName }), _jsx("text", { fg: theme.textMuted, children: " \u2502 CTX " }), _jsxs("text", { fg: theme.text, children: [formatTokens(used), "/", formatTokens(limit)] }), _jsxs("text", { fg: theme.textMuted, children: [" (", contextUsage.percent, "%)"] })] })] }));
}
