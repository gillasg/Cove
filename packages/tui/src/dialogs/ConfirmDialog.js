import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from "react";
import { useKeyboard } from "@opentui/react";
import { TextAttributes } from "@opentui/core";
import { theme } from "../theme";
export function ConfirmDialog({ message, command, onChoice, showAlways = true }) {
    const [selected, setSelected] = useState(0);
    const options = [
        { label: "Confirm", value: "confirm" },
        { label: "Cancel", value: "cancel" },
    ];
    if (showAlways) {
        options.push({ label: "Always Allow", value: "always" });
    }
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
        else if (event.name === "escape" || event.name === "n") {
            onChoice("cancel");
        }
        else if (event.name === "y") {
            onChoice("confirm");
        }
        else if (event.name === "a" && showAlways) {
            onChoice("always");
        }
    });
    return (_jsxs("box", { flexDirection: "column", borderStyle: "rounded", borderColor: theme.warning, paddingLeft: 2, paddingRight: 2, paddingTop: 1, paddingBottom: 1, children: [_jsx("box", { marginBottom: 1, children: _jsx("text", { fg: theme.warning, children: _jsx("b", { children: "Confirmation Required" }) }) }), _jsx("text", { children: message }), command && (_jsxs("box", { marginTop: 1, children: [_jsx("text", { fg: theme.textMuted, children: "Command: " }), _jsx("text", { fg: theme.text, children: command })] })), _jsx("box", { marginTop: 1, gap: 2, children: options.map((opt, i) => (_jsx("text", { fg: i === selected ? theme.text : theme.textMuted, attributes: i === selected ? TextAttributes.BOLD : TextAttributes.NONE, children: i === selected ? `[${opt.label}]` : ` ${opt.label} ` }, opt.value))) }), _jsx("box", { marginTop: 1, children: _jsxs("text", { fg: theme.textMuted, children: ["y=confirm, n=cancel", showAlways ? ", a=always" : "", ", Left/Right=select, Enter=choose"] }) })] }));
}
