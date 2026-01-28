import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { useKeyboard } from "@opentui/react";
import { TextAttributes } from "@opentui/core";
import { theme } from "../theme";
export function RetryDialog({ toolName, errorMessage, attempt, onChoice }) {
    const [selected, setSelected] = useState(0);
    const options = [
        { label: "Retry", value: "retry" },
        { label: "Skip", value: "skip" },
        { label: "Abort", value: "abort" },
    ];
    useKeyboard((event) => {
        if (event.name === "left") {
            setSelected(prev => Math.max(0, prev - 1));
        }
        else if (event.name === "right") {
            setSelected(prev => Math.min(options.length - 1, prev + 1));
        }
        else if (event.name === "return") {
            onChoice(options[selected].value);
        }
        else if (event.name === "r") {
            onChoice("retry");
        }
        else if (event.name === "s") {
            onChoice("skip");
        }
        else if (event.name === "a" || event.name === "escape") {
            onChoice("abort");
        }
    });
    return (_jsxs("box", { flexDirection: "column", borderStyle: "rounded", borderColor: theme.error, paddingLeft: 2, paddingRight: 2, paddingTop: 1, paddingBottom: 1, children: [_jsx("box", { marginBottom: 1, children: _jsx("text", { fg: theme.error, children: _jsx("b", { children: "Tool Error - Retry?" }) }) }), _jsxs("box", { marginBottom: 1, children: [_jsx("text", { fg: theme.textMuted, children: "Tool: " }), _jsx("text", { fg: theme.text, children: toolName }), _jsx("text", { fg: theme.textMuted, children: ` (attempt ${attempt})` })] }), _jsx("box", { marginBottom: 1, children: _jsx("text", { children: errorMessage.slice(0, 200) }) }), _jsx("box", { marginTop: 1, gap: 2, children: options.map((opt, i) => (_jsx("text", { fg: i === selected ? theme.text : theme.textMuted, attributes: i === selected ? TextAttributes.BOLD : TextAttributes.NONE, children: i === selected ? `[${opt.label}]` : ` ${opt.label} ` }, opt.value))) }), _jsx("box", { marginTop: 1, children: _jsx("text", { fg: theme.textMuted, children: "r=retry, s=skip, a=abort, Left/Right=select, Enter=choose" }) })] }));
}
