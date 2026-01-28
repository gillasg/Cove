import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { theme } from "../theme";
export function Header({ title = "COVE", isActive = false }) {
    return (_jsxs("box", { flexDirection: "row", justifyContent: "space-between", paddingLeft: 2, paddingRight: 2, paddingTop: 1, paddingBottom: 1, borderStyle: "single", border: ["bottom"], borderColor: theme.primaryDim, children: [_jsx("text", { fg: theme.text, children: title }), _jsx("text", { fg: theme.textMuted, children: "v0.1" })] }));
}
