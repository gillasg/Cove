import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useKeyboard } from "@opentui/react";
import { theme } from "../theme";
export function HelpDialog({ onClose }) {
    useKeyboard((event) => {
        if (event.name === "escape" || event.name === "q") {
            onClose();
        }
    });
    return (_jsxs("box", { flexDirection: "column", borderStyle: "double", borderColor: theme.border, paddingLeft: 2, paddingRight: 2, paddingTop: 1, paddingBottom: 1, children: [_jsx("box", { marginBottom: 1, children: _jsx("text", { fg: theme.primary, children: _jsx("b", { children: "Help - Cove Commands" }) }) }), _jsxs("box", { marginBottom: 1, flexDirection: "column", children: [_jsx("text", { fg: theme.primary, children: _jsx("b", { children: "General" }) }), _jsx("text", { children: "  /help     - Show this help" }), _jsx("text", { children: "  /exit     - Exit Cove" }), _jsx("text", { children: "  /clear    - Clear conversation" })] }), _jsxs("box", { marginBottom: 1, flexDirection: "column", children: [_jsx("text", { fg: theme.primary, children: _jsx("b", { children: "Context" }) }), _jsx("text", { children: "  /context  - Show context usage" }), _jsx("text", { children: "  /compact  - Compress context" })] }), _jsxs("box", { marginBottom: 1, flexDirection: "column", children: [_jsx("text", { fg: theme.primary, children: _jsx("b", { children: "Sessions" }) }), _jsx("text", { children: "  /sessions - List saved sessions" }), _jsx("text", { children: "  /save     - Save current session" }), _jsx("text", { children: "  /load id  - Load a session" }), _jsx("text", { children: "  /new      - Start new session" })] }), _jsxs("box", { marginBottom: 1, flexDirection: "column", children: [_jsx("text", { fg: theme.primary, children: _jsx("b", { children: "Shell" }) }), _jsx("text", { children: "  !cmd      - Run shell command" }), _jsx("text", { children: "  !cmd &    - Run in background" }), _jsx("text", { children: "  /bashes   - List background shells" })] }), _jsx("box", { marginTop: 1, children: _jsx("text", { fg: theme.textMuted, children: "Press Esc or q to close" }) })] }));
}
