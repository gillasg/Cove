import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { theme } from "../theme";
import { TextAttributes } from "@opentui/core";
function getStatusIcon(status) {
    switch (status) {
        case "pending":
            return "o";
        case "in_progress":
            return "~";
        case "completed":
            return "*";
        case "cancelled":
            return "x";
        default:
            return "?";
    }
}
function getStatusColor(status) {
    switch (status) {
        case "pending":
            return theme.textMuted;
        case "in_progress":
            return theme.warning;
        case "completed":
            return theme.success;
        case "cancelled":
            return theme.error;
        default:
            return theme.text;
    }
}
export function TodoPanel({ todos, isThinking }) {
    const activeTodos = todos.filter((t) => t.status === "pending" || t.status === "in_progress");
    const displayTodos = todos.slice(0, 5);
    const hasMore = todos.length > 5;
    const shouldShow = activeTodos.length > 0 && isThinking;
    if (!shouldShow)
        return null;
    return (_jsxs("box", { flexDirection: "column", borderStyle: "single", borderColor: theme.border, paddingLeft: 1, paddingRight: 1, marginLeft: 1, marginRight: 1, marginBottom: 1, children: [_jsxs("box", { marginBottom: 0, children: [_jsx("text", { fg: theme.primary, attributes: TextAttributes.BOLD, children: "Tasks" }), _jsx("text", { fg: theme.textMuted, children: ` (${activeTodos.length} active)` })] }), displayTodos.map((todo) => {
                const isStruck = todo.status === "completed" || todo.status === "cancelled";
                const todoColor = todo.status === "completed"
                    ? theme.textMuted
                    : todo.status === "in_progress"
                        ? theme.text
                        : theme.textMuted;
                const todoText = todo.content.length > 60
                    ? todo.content.slice(0, 57) + "..."
                    : todo.content;
                return (_jsxs("box", { children: [_jsx("text", { fg: getStatusColor(todo.status), children: `${getStatusIcon(todo.status)} ` }), todo.priority === "high" && (_jsx("text", { fg: theme.error, attributes: TextAttributes.BOLD, children: "! " })), _jsx("text", { fg: todoColor, attributes: isStruck ? TextAttributes.STRIKETHROUGH : TextAttributes.NONE, children: todoText })] }, todo.id));
            }), hasMore && (_jsx("text", { fg: theme.textMuted, children: `... and ${todos.length - 5} more` }))] }));
}
