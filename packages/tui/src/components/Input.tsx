import React, { useState, useEffect, useMemo, useRef } from "react";
import { useKeyboard, useRenderer, useTerminalDimensions } from "@opentui/react";
import { TextAttributes } from "@opentui/core";
import { theme } from "../theme";
import type { CommandHistory } from "@cove/core";

export interface SubmenuItem {
  value: string;
  label: string;
}

export interface SlashCommandItem {
  cmd: string;
  description: string;
  hasSubmenu?: boolean;
  submenuItems?: SubmenuItem[];
}

interface InputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (value: string) => void;
  disabled?: boolean;
  isStreaming?: boolean;
  queuedMessages?: string[];
  onQueue?: (value: string) => void;
  history?: CommandHistory;
  slashCommands?: SlashCommandItem[];
  onSlashCommand?: (cmd: string, arg?: string) => void;
}

type MenuState = 
  | { type: "closed" }
  | { type: "main"; selectedIndex: number }
  | { type: "submenu"; parentCmd: SlashCommandItem; selectedIndex: number };

const MAX_VISIBLE_ITEMS = 15;

export function Input({ value, onChange, onSubmit, disabled, isStreaming, queuedMessages, onQueue, history, slashCommands, onSlashCommand }: InputProps) {
  const { width: termCols } = useTerminalDimensions();
  const renderer = useRenderer();
  const [cursorPos, setCursorPos] = useState(0);
  const [menuState, setMenuState] = useState<MenuState>({ type: "closed" });
  const lastInternalValueRef = useRef<string>(value);
  
  // Pulsing cursor state
  const [cursorBright, setCursorBright] = useState(true);
  const [isTyping, setIsTyping] = useState(false);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  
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
    if (isTyping || disabled) return;
    
    const interval = setInterval(() => {
      setCursorBright((prev) => !prev);
    }, 600);
    
    return () => clearInterval(interval);
  }, [isTyping, disabled]);

  const commitChange = (nextValue: string, nextCursorPos?: number) => {
    lastInternalValueRef.current = nextValue;
    onChange(nextValue);
    if (nextCursorPos !== undefined) {
      setCursorPos(nextCursorPos);
    }
  };

  // Determine if we should show the menu (only when / is at position 0)
  const shouldShowMenu = value.startsWith("/") && !value.includes(" ");

  // Support terminal paste into the main input box.
  useEffect(() => {
    if (disabled) return;

    const handlePaste = (event: { text: string }) => {
      const text = event.text ?? "";
      if (!text) return;

      const safeCursorPos = Math.min(cursorPos, value.length);
      const nextValue = value.slice(0, safeCursorPos) + text + value.slice(safeCursorPos);

      // If a slash command was open and the paste adds a space, close the menu.
      if (value.startsWith("/") && !value.includes(" ") && text.includes(" ")) {
        setMenuState({ type: "closed" });
      }

      commitChange(nextValue, safeCursorPos + text.length);
    };

    const keyInput = renderer.keyInput as unknown as {
      on(event: "paste", handler: (e: { text: string }) => void): void;
      off(event: "paste", handler: (e: { text: string }) => void): void;
    };

    keyInput.on("paste", handlePaste);
    return () => keyInput.off("paste", handlePaste);
  }, [renderer, disabled, value, cursorPos]);

  // Filter commands based on current input
  const filtered = useMemo(() => {
    if (!shouldShowMenu || !slashCommands || slashCommands.length === 0) return [];
    const prefix = value;
    return slashCommands.filter((c) => c.cmd.startsWith(prefix));
  }, [shouldShowMenu, slashCommands, value]);

  // Open/close menu based on input
  useEffect(() => {
    if (shouldShowMenu && filtered.length > 0 && menuState.type === "closed") {
      setMenuState({ type: "main", selectedIndex: 0 });
    } else if (!shouldShowMenu && menuState.type !== "closed") {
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
  const getSubmenuItems = (cmd: SlashCommandItem): SubmenuItem[] => {
    return [{ value: "__back__", label: "← Back" }, ...(cmd.submenuItems || [])];
  };

  useKeyboard((event) => {
    if (disabled) return;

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
        const maxIndex = filtered.length - 1;
        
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
            } else {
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
      } else if (menuState.type === "submenu") {
        const items = getSubmenuItems(menuState.parentCmd);
        const maxIndex = items.length - 1;
        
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
            } else {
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
      } else {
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

    // Text input (supports punctuation + IME + some paste streams)
    if (!event.ctrl && !event.option && seq) {
      // Ignore control chars / escape sequences.
      if (!/[\x00-\x1F\x7F]/.test(seq)) {
        if (shouldShowMenu && seq.includes(" ")) {
          setMenuState({ type: "closed" });
        }
        const safeCursorPos = Math.min(cursorPos, value.length);
        const newValue = value.slice(0, safeCursorPos) + seq + value.slice(safeCursorPos);
        commitChange(newValue, safeCursorPos + seq.length);
        return;
      }
    }

    // Fallback: single-char names from the keymap
    const char = event.name.length === 1 ? event.name : event.name === "space" ? " " : null;
    if (char && !event.ctrl && !event.option) {
      if (char === " " && shouldShowMenu) setMenuState({ type: "closed" });
      const safeCursorPos = Math.min(cursorPos, value.length);
      const newValue = value.slice(0, safeCursorPos) + char + value.slice(safeCursorPos);
      commitChange(newValue, safeCursorPos + 1);
    }
  });

  // Render menu items with scroll support
  const renderMainMenu = () => {
    if (menuState.type !== "main") return null;
    
    // Calculate scroll offset to keep selection visible
    const selectedIdx = menuState.selectedIndex;
    let scrollOffset = 0;
    if (selectedIdx >= MAX_VISIBLE_ITEMS) {
      scrollOffset = selectedIdx - MAX_VISIBLE_ITEMS + 1;
    }
    
    const visibleItems = filtered.slice(scrollOffset, scrollOffset + MAX_VISIBLE_ITEMS);
    const hasMoreAbove = scrollOffset > 0;
    const hasMoreBelow = scrollOffset + MAX_VISIBLE_ITEMS < filtered.length;
    
    return (
      <box
        flexDirection="column"
        borderStyle="single"
        borderColor={theme.border}
        paddingLeft={1}
        paddingRight={1}
        marginBottom={1}
      >
        {hasMoreAbove && (
          <text fg={theme.textMuted}>  ↑ {scrollOffset} more above</text>
        )}
        {visibleItems.map((item, idx) => {
          const actualIdx = idx + scrollOffset;
          const selected = actualIdx === menuState.selectedIndex;
          // Build the full line as a single string for consistent highlighting
          const line = `${selected ? "▸ " : "  "}${item.cmd.padEnd(12)} ${item.description}`;
          return (
            <box key={`${item.cmd}-${actualIdx}`} height={1}>
              <text
                fg={selected ? theme.primary : theme.text}
                bg={selected ? theme.bgCard : undefined}
                attributes={selected ? TextAttributes.BOLD : TextAttributes.NONE}
              >
                {line}
              </text>
            </box>
          );
        })}
        {hasMoreBelow && (
          <text fg={theme.textMuted}>  ↓ {filtered.length - scrollOffset - MAX_VISIBLE_ITEMS} more below</text>
        )}
      </box>
    );
  };

  const renderSubmenu = () => {
    if (menuState.type !== "submenu") return null;
    const items = getSubmenuItems(menuState.parentCmd);
    
    // Calculate scroll offset to keep selection visible
    const selectedIdx = menuState.selectedIndex;
    let scrollOffset = 0;
    if (selectedIdx >= MAX_VISIBLE_ITEMS) {
      scrollOffset = selectedIdx - MAX_VISIBLE_ITEMS + 1;
    }
    
    const visibleItems = items.slice(scrollOffset, scrollOffset + MAX_VISIBLE_ITEMS);
    const hasMoreAbove = scrollOffset > 0;
    const hasMoreBelow = scrollOffset + MAX_VISIBLE_ITEMS < items.length;
    
    return (
      <box
        flexDirection="column"
        borderStyle="single"
        borderColor={theme.border}
        paddingLeft={1}
        paddingRight={1}
        marginBottom={1}
      >
        {hasMoreAbove && (
          <text fg={theme.textMuted}>  ↑ {scrollOffset} more above</text>
        )}
        {visibleItems.map((item, idx) => {
          const actualIdx = idx + scrollOffset;
          const selected = actualIdx === menuState.selectedIndex;
          const isBack = item.value === "__back__";
          // Build the full line as a single string for consistent highlighting
          const line = `${selected ? "▸ " : "  "}${item.label}`;
          return (
            <box key={`${item.value}-${actualIdx}`} height={1}>
              <text
                fg={selected ? theme.primary : (isBack ? theme.textMuted : theme.text)}
                bg={selected ? theme.bgCard : undefined}
                attributes={selected ? TextAttributes.BOLD : TextAttributes.NONE}
              >
                {line}
              </text>
            </box>
          );
        })}
        {hasMoreBelow && (
          <text fg={theme.textMuted}>  ↓ {items.length - scrollOffset - MAX_VISIBLE_ITEMS} more below</text>
        )}
      </box>
    );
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
    <box position="relative" flexShrink={0}>
      {isMenuOpen && (
        <box position="absolute" left={0} right={0} bottom={showQueuedIndicator ? 5 : 4} zIndex={50}>
          {menuState.type === "main" && filtered.length > 0 && renderMainMenu()}
          {menuState.type === "submenu" && renderSubmenu()}
          {menuState.type === "main" && filtered.length === 0 && (
            <box
              flexDirection="column"
              borderStyle="single"
              borderColor={theme.border}
              paddingLeft={1}
              paddingRight={1}
            >
              <text fg={theme.textMuted}>No matching commands</text>
            </box>
          )}
        </box>
      )}

      {showQueuedIndicator && (
        <box position="absolute" left={0} right={0} bottom={4} zIndex={40}>
          <box paddingLeft={1} paddingRight={1} borderStyle="single" borderColor={theme.border} backgroundColor={theme.bg}>
            <text fg={theme.textMuted}>Queued ({queuedCount}): {queuedPreview.length > 50 ? queuedPreview.slice(0, 47) + "..." : queuedPreview}  </text>
            <text fg={theme.textMuted} attributes={TextAttributes.DIM}>(Esc to unqueue)</text>
          </box>
        </box>
      )}

      <box
        borderStyle="single"
        border={["top"]}
        borderColor={theme.primaryDim}
      />
      <box
        flexDirection="row"
        backgroundColor={theme.bg}
        paddingLeft={1}
        paddingRight={1}
        height={2}
      >
        <text fg={value.length > 0 ? theme.borderUser : theme.textMuted}>&gt; </text>
        {disabled ? null : (
          <>
             <text fg={theme.text} bg={theme.bg}>{beforeCursor}</text>
             {/* Pulsing red cursor - bright when typing, pulses when idle */}
             <text 
               fg={theme.bg} 
               bg={cursorBright ? "#cc4444" : "#662222"} 
               attributes={TextAttributes.BOLD}
             >
               {cursorChar}
             </text>
             <text fg={theme.text} bg={theme.bg}>{afterCursor}</text>
           </>
          )}
       </box>

      <box
        borderStyle="single"
        border={["bottom"]}
        borderColor={theme.primaryDim}
      />
    </box>
  );
}
