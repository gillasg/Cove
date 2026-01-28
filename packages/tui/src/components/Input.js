import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState, useEffect, useMemo, useRef } from "react";
import { useKeyboard, useTerminalDimensions } from "@opentui/react";
import { TextAttributes } from "@opentui/core";
import { theme } from "../theme";
const MAX_VISIBLE_ITEMS = 8;
export function Input({ value, onChange, onSubmit, disabled, isStreaming, queuedMessages, onQueue, history, slashCommands, onSlashCommand }) {
    const { width: termCols } = useTerminalDimensions();
    const [cursorPos, setCursorPos] = useState(0);
    const [menuState, setMenuState] = useState({ type: "closed" });
    const lastInternalValueRef = useRef(value);
    // Pulsing cursor state
    const [cursorBright, setCursorBright] = useState(true);
    const [isTyping, setIsTyping] = useState(false);
    const typingTimeoutRef = useRef(null);
    // Track typing activity - when value changes, mark as typing
    useEffect(() => {
        setIsTyping(true);
        setCursorBright(true);
        if (typingTimeoutRef.current) {
            clearTimeout(typingTimeoutRef.current);
        }
        typingTimeoutRef.current = setTimeout(() => {
            setIsTyping(false);
        }, 150);
        return () => {
            if (typingTimeoutRef.current) {
                clearTimeout(typingTimeoutRef.current);
            }
        };
    }, [value]);
    // Pulse effect when idle
    useEffect(() => {
        if (isTyping || disabled)
            return;
        const interval = setInterval(() => {
            setCursorBright((prev) => !prev);
        }, 600);
        return () => clearInterval(interval);
    }, [isTyping, disabled]);
    const commitChange = (nextValue, nextCursorPos) => {
        lastInternalValueRef.current = nextValue;
        onChange(nextValue);
        if (nextCursorPos !== undefined) {
            setCursorPos(nextCursorPos);
        }
    };
    // Determine if we should show the menu (only when / is at position 0)
    const shouldShowMenu = value.startsWith("/") && !value.includes(" ");
    // Filter commands based on current input
    const filtered = useMemo(() => {
        if (!shouldShowMenu || !slashCommands || slashCommands.length === 0)
            return [];
        const prefix = value;
        return slashCommands.filter((c) => c.cmd.startsWith(prefix));
    }, [shouldShowMenu, slashCommands, value]);
    // Open/close menu based on input
    useEffect(() => {
        if (shouldShowMenu && filtered.length > 0 && menuState.type === "closed") {
            setMenuState({ type: "main", selectedIndex: 0 });
        }
        else if (!shouldShowMenu && menuState.type !== "closed") {
            setMenuState({ type: "closed" });
        }
    }, [shouldShowMenu, filtered.length]);
    // Reset selection when filtered list changes
    useEffect(() => {
        if (menuState.type === "main") {
            setMenuState({ type: "main", selectedIndex: 0 });
        }
    }, [value]);
    // Keep cursor in a valid range. If the value changed outside of this
    // component (paste, queued restore, etc.) prefer placing cursor at end.
    useEffect(() => {
        if (value !== lastInternalValueRef.current) {
            lastInternalValueRef.current = value;
            setCursorPos(value.length);
            return;
        }
        if (cursorPos > value.length) {
            setCursorPos(value.length);
        }
    }, [value]);
    // Get submenu items for display
    const getSubmenuItems = (cmd) => {
        return [{ value: "__back__", label: "← Back" }, ...(cmd.submenuItems || [])];
    };
    useKeyboard((event) => {
        if (disabled)
            return;
        const isMenuOpen = menuState.type !== "closed";
        // Escape: close menu but keep text
        if (event.name === "escape" && isMenuOpen) {
            setMenuState({ type: "closed" });
            return;
        }
        // Backspace - handle early so it works even when menu is open
        const seq = event.sequence ?? "";
        if (event.name === "backspace" || seq === "\b" || seq === "\x7f") {
            const safeCursorPos = Math.min(cursorPos, value.length);
            if (safeCursorPos > 0) {
                const newValue = value.slice(0, safeCursorPos - 1) + value.slice(safeCursorPos);
                commitChange(newValue, safeCursorPos - 1);
            }
            return;
        }
        // Arrow navigation in menu
        if (isMenuOpen) {
            if (menuState.type === "main") {
                const maxIndex = Math.min(filtered.length, MAX_VISIBLE_ITEMS) - 1;
                if (event.name === "up") {
                    setMenuState({
                        type: "main",
                        selectedIndex: menuState.selectedIndex > 0 ? menuState.selectedIndex - 1 : maxIndex
                    });
                    return;
                }
                if (event.name === "down") {
                    setMenuState({
                        type: "main",
                        selectedIndex: menuState.selectedIndex < maxIndex ? menuState.selectedIndex + 1 : 0
                    });
                    return;
                }
                if (event.name === "return") {
                    const item = filtered[menuState.selectedIndex];
                    if (item) {
                        if (item.hasSubmenu && item.submenuItems && item.submenuItems.length > 0) {
                            // Show submenu
                            commitChange(item.cmd, item.cmd.length);
                            setMenuState({ type: "submenu", parentCmd: item, selectedIndex: 0 });
                        }
                        else {
                            // Execute immediately
                            setMenuState({ type: "closed" });
                            if (onSlashCommand) {
                                onSlashCommand(item.cmd);
                            }
                            commitChange("", 0);
                        }
                    }
                    return;
                }
            }
            else if (menuState.type === "submenu") {
                const items = getSubmenuItems(menuState.parentCmd);
                const maxIndex = Math.min(items.length, MAX_VISIBLE_ITEMS) - 1;
                if (event.name === "up") {
                    setMenuState({
                        ...menuState,
                        selectedIndex: menuState.selectedIndex > 0 ? menuState.selectedIndex - 1 : maxIndex
                    });
                    return;
                }
                if (event.name === "down") {
                    setMenuState({
                        ...menuState,
                        selectedIndex: menuState.selectedIndex < maxIndex ? menuState.selectedIndex + 1 : 0
                    });
                    return;
                }
                if (event.name === "return") {
                    const item = items[menuState.selectedIndex];
                    if (item) {
                        if (item.value === "__back__") {
                            // Go back to main menu
                            setMenuState({ type: "main", selectedIndex: 0 });
                        }
                        else {
                            // Execute with argument
                            setMenuState({ type: "closed" });
                            if (onSlashCommand) {
                                onSlashCommand(menuState.parentCmd.cmd, item.value);
                            }
                            commitChange("", 0);
                        }
                    }
                    return;
                }
            }
        }
        // Command history with Ctrl+P/N (only when menu is closed)
        if (history && !isMenuOpen) {
            if (event.ctrl && event.name === "p") {
                const prev = history.getPrevious();
                if (prev !== null) {
                    commitChange(prev, prev.length);
                }
                return;
            }
            if (event.ctrl && event.name === "n") {
                const next = history.getNext();
                if (next !== null) {
                    commitChange(next, next.length);
                }
                return;
            }
        }
        // Basic text editing
        if (event.name === "return") {
            if (history && value.trim()) {
                history.add(value);
            }
            if (isStreaming && onQueue && value.trim()) {
                onQueue(value);
            }
            else {
                onSubmit(value);
            }
            return;
        }
        if (event.name === "delete") {
            if (cursorPos < value.length) {
                const newValue = value.slice(0, cursorPos) + value.slice(cursorPos + 1);
                commitChange(newValue);
            }
            return;
        }
        if (event.name === "left") {
            setCursorPos(Math.max(0, cursorPos - 1));
            return;
        }
        if (event.name === "right") {
            setCursorPos(Math.min(value.length, cursorPos + 1));
            return;
        }
        if (event.name === "home" || (event.ctrl && event.name === "a")) {
            setCursorPos(0);
            return;
        }
        if (event.name === "end" || (event.ctrl && event.name === "e")) {
            setCursorPos(value.length);
            return;
        }
        // Handle printable characters
        const char = event.name.length === 1 ? event.name : (event.name === "space" ? " " : null);
        if (char && !event.ctrl && !event.option) {
            // Auto-close menu when space is typed after a command
            if (char === " " && shouldShowMenu) {
                setMenuState({ type: "closed" });
            }
            const newValue = value.slice(0, cursorPos) + char + value.slice(cursorPos);
            commitChange(newValue, cursorPos + 1);
        }
    });
    // Render menu items
    const renderMainMenu = () => {
        if (menuState.type !== "main")
            return null;
        const visibleItems = filtered.slice(0, MAX_VISIBLE_ITEMS);
        const hasMore = filtered.length > MAX_VISIBLE_ITEMS;
        return (_jsxs("box", { flexDirection: "column", borderStyle: "single", borderColor: theme.border, paddingLeft: 1, paddingRight: 1, marginBottom: 1, children: [visibleItems.map((item, idx) => {
                    const selected = idx === menuState.selectedIndex;
                    // Build the full line as a single string for consistent highlighting
                    const line = `${selected ? "▸ " : "  "}${item.cmd.padEnd(12)} ${item.description}`;
                    return (_jsx("box", { height: 1, children: _jsx("text", { fg: selected ? theme.primary : theme.text, bg: selected ? theme.bgCard : undefined, attributes: selected ? TextAttributes.BOLD : TextAttributes.NONE, children: line }) }, `${item.cmd}-${idx}`));
                }), hasMore && (_jsxs("text", { fg: theme.textMuted, children: ["  ... ", filtered.length - MAX_VISIBLE_ITEMS, " more"] }))] }));
    };
    const renderSubmenu = () => {
        if (menuState.type !== "submenu")
            return null;
        const items = getSubmenuItems(menuState.parentCmd);
        const visibleItems = items.slice(0, MAX_VISIBLE_ITEMS);
        const hasMore = items.length > MAX_VISIBLE_ITEMS;
        return (_jsxs("box", { flexDirection: "column", borderStyle: "single", borderColor: theme.border, paddingLeft: 1, paddingRight: 1, marginBottom: 1, children: [visibleItems.map((item, idx) => {
                    const selected = idx === menuState.selectedIndex;
                    const isBack = item.value === "__back__";
                    // Build the full line as a single string for consistent highlighting
                    const line = `${selected ? "▸ " : "  "}${item.label}`;
                    return (_jsx("box", { height: 1, children: _jsx("text", { fg: selected ? theme.primary : (isBack ? theme.textMuted : theme.text), bg: selected ? theme.bgCard : undefined, attributes: selected ? TextAttributes.BOLD : TextAttributes.NONE, children: line }) }, `${item.value}-${idx}`));
                }), hasMore && (_jsxs("text", { fg: theme.textMuted, children: ["  ... ", items.length - MAX_VISIBLE_ITEMS, " more"] }))] }));
    };
    // Prevent the input box from growing taller as text wraps. We render a
    // horizontally scrolled slice of the input so the bar stays a fixed height.
    //
    // Column math (approx): terminal width minus App padding (2), minus border
    // (2), minus input padding (2), minus prompt (2) = termCols - 8.
    const inputTextCols = Math.max(1, (termCols || 80) - 8);
    const safeCursorPos = Math.min(cursorPos, value.length);
    const start = Math.max(0, safeCursorPos - (inputTextCols - 1));
    const end = start + inputTextCols;
    const visible = value.slice(start, end);
    const cursorInView = safeCursorPos - start;
    const beforeCursor = visible.slice(0, cursorInView);
    const cursorChar = visible[cursorInView] || " ";
    const afterCursor = visible.slice(cursorInView + 1);
    const isMenuOpen = menuState.type !== "closed" && !disabled;
    const queuedCount = queuedMessages?.length ?? 0;
    const showQueuedIndicator = queuedCount > 0;
    const queuedPreview = queuedMessages?.[0] ?? "";
    return (
    // Keep the input bar height stable. The slash menu + queued banner are
    // rendered as absolute-positioned overlays so they don't push layout.
    _jsxs("box", { position: "relative", flexShrink: 0, children: [isMenuOpen && (_jsxs("box", { position: "absolute", left: 0, right: 0, bottom: showQueuedIndicator ? 5 : 4, zIndex: 50, children: [menuState.type === "main" && filtered.length > 0 && renderMainMenu(), menuState.type === "submenu" && renderSubmenu(), menuState.type === "main" && filtered.length === 0 && (_jsx("box", { flexDirection: "column", borderStyle: "single", borderColor: theme.border, paddingLeft: 1, paddingRight: 1, children: _jsx("text", { fg: theme.textMuted, children: "No matching commands" }) }))] })), showQueuedIndicator && (_jsx("box", { position: "absolute", left: 0, right: 0, bottom: 4, zIndex: 40, children: _jsxs("box", { paddingLeft: 1, paddingRight: 1, borderStyle: "single", borderColor: theme.border, backgroundColor: theme.bg, children: [_jsxs("text", { fg: theme.textMuted, children: ["Queued (", queuedCount, "): ", queuedPreview.length > 50 ? queuedPreview.slice(0, 47) + "..." : queuedPreview, "  "] }), _jsx("text", { fg: theme.textMuted, attributes: TextAttributes.DIM, children: "(Esc to unqueue)" })] }) })), _jsx("box", { borderStyle: "single", border: ["top"], borderColor: theme.primaryDim }), _jsxs("box", { flexDirection: "row", backgroundColor: theme.bg, paddingLeft: 1, paddingRight: 1, height: 2, children: [_jsx("text", { fg: value.length > 0 ? theme.borderUser : theme.textMuted, children: "> " }), disabled ? null : (_jsxs(_Fragment, { children: [_jsx("text", { fg: theme.text, bg: theme.bg, children: beforeCursor }), _jsx("text", { fg: theme.bg, bg: cursorBright ? "#cc4444" : "#662222", attributes: TextAttributes.BOLD, children: cursorChar }), _jsx("text", { fg: theme.text, bg: theme.bg, children: afterCursor })] }))] }), _jsx("box", { borderStyle: "single", border: ["bottom"], borderColor: theme.primaryDim })] }));
}
