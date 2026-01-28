import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { TextAttributes } from "@opentui/core";
import { useKeyboard } from "@opentui/react";
import { theme } from "../theme";
export function AuthSetup({ onComplete }) {
    useKeyboard((event) => {
        if (event.name === "return" || event.name === "space") {
            onComplete();
        }
    });
    return (_jsxs("box", { flexDirection: "column", flexGrow: 1, paddingTop: 2, paddingLeft: 2, paddingRight: 2, children: [_jsx("text", { fg: theme.primary, attributes: TextAttributes.BOLD, children: "Welcome to Cove" }), _jsx("text", { children: "" }), _jsx("text", { fg: theme.text, children: "To get started:" }), _jsx("text", { children: "" }), _jsxs("text", { fg: theme.textMuted, children: ["  1. Type ", _jsx("text", { fg: theme.secondary, children: "/provider" }), " and choose a provider"] }), _jsx("text", { fg: theme.textMuted, children: "  2. When prompted, enter your API key" }), _jsxs("text", { fg: theme.textMuted, children: ["  3. Type ", _jsx("text", { fg: theme.secondary, children: "/model" }), " to change model"] }), _jsx("text", { fg: theme.textMuted, children: "  4. Start chatting with Cove" }), _jsx("text", { children: "" }), _jsx("text", { fg: theme.textMuted, children: "Press Enter to continue..." })] }));
}
