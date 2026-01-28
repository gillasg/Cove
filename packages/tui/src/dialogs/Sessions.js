import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect } from "react";
import { useKeyboard } from "@opentui/react";
import { TextAttributes } from "@opentui/core";
import { theme } from "../theme";
import { listSessions } from "@cove/core";
export function Sessions({ onSelect, onClose }) {
    const [sessions, setSessions] = useState([]);
    const [selectedIndex, setSelectedIndex] = useState(0);
    useEffect(() => {
        setSessions(listSessions());
    }, []);
    useKeyboard((event) => {
        if (event.name === "escape" || event.name === "q") {
            onClose();
            return;
        }
        if (event.name === "up") {
            setSelectedIndex(prev => Math.max(0, prev - 1));
            return;
        }
        if (event.name === "down") {
            setSelectedIndex(prev => Math.min(sessions.length - 1, prev + 1));
            return;
        }
        if (event.name === "return" && sessions.length > 0) {
            onSelect(sessions[selectedIndex]);
            return;
        }
    });
    const formatDate = (dateStr) => {
        const date = new Date(dateStr);
        return date.toLocaleDateString() + " " + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };
    return (_jsxs("box", { flexDirection: "column", borderStyle: "double", borderColor: theme.border, paddingLeft: 2, paddingRight: 2, paddingTop: 1, paddingBottom: 1, children: [_jsx("box", { marginBottom: 1, children: _jsx("text", { fg: theme.primary, children: _jsx("b", { children: "Sessions" }) }) }), sessions.length === 0 ? (_jsx("box", { children: _jsx("text", { fg: theme.textMuted, children: "No saved sessions" }) })) : (_jsx("box", { flexDirection: "column", children: sessions.slice(0, 10).map((session, i) => (_jsxs("box", { children: [_jsx("text", { fg: i === selectedIndex ? theme.text : undefined, attributes: i === selectedIndex ? TextAttributes.INVERSE : TextAttributes.NONE, children: ` ${session.title.slice(0, 40).padEnd(40)}  ` }), _jsx("text", { fg: theme.textMuted, children: formatDate(session.updatedAt) }), _jsx("text", { children: "  " }), _jsx("text", { fg: theme.textMuted, children: session.variant }), _jsx("text", { children: "  " }), _jsx("text", { fg: theme.textMuted, children: session.modelId })] }, session.id))) })), _jsx("box", { marginTop: 1, children: _jsx("text", { fg: theme.textMuted, children: "Up/Down navigate | Enter select | Esc close" }) })] }));
}
