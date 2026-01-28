import React, { memo, useState, useEffect } from "react";
import { TextAttributes } from "@opentui/core";
import { theme, SPINNER_FRAMES } from "../theme";
import { DiffViewer } from "./DiffViewer";
import type { DiffInfo } from "@cove/core";

interface SubagentToolInfo {
  name: string;
  args?: Record<string, unknown>;
  success?: boolean;
}

interface MessageProps {
  role: "user" | "assistant" | "tool" | "thinking" | "subagent";
  content: string;
  toolName?: string;
  toolParams?: Record<string, unknown>;
  toolArgsText?: string;
  success?: boolean;
  diff?: DiffInfo;
  isStreaming?: boolean;
  durationMs?: number;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  startTime?: number;
  outputPreview?: string;
  // Individual collapse states
  collapseThinking?: boolean;
  collapseDiff?: boolean;
  collapseSubagent?: boolean;
  onToggleThinking?: () => void;
  onToggleDiff?: () => void;
  onToggleSubagent?: () => void;
  // Subagent fields
  subagentId?: string;
  subagentTools?: SubagentToolInfo[];
  subagentFailed?: boolean;
  subagentSummary?: string;
  // Selection
  isSelected?: boolean;
  onSelect?: () => void;
}

function formatArgsSnippet(argsText?: string): string {
  if (!argsText) return "";
  const compact = argsText.replace(/\s+/g, " ").trim();
  if (!compact) return "";
  return compact.length > 80 ? compact.slice(0, 77) + "..." : compact;
}

function formatToolArg(params?: Record<string, unknown>): string {
  if (!params) return "";

  const firstParam = Object.entries(params).find(([k]) =>
    ["path", "pattern", "command", "query", "url"].includes(k)
  );
  if (firstParam) {
    const val = String(firstParam[1]);
    return val.length > 60 ? val.slice(0, 57) + "..." : val;
  }
  return "";
}

function formatSubagentToolDisplay(tool: SubagentToolInfo): string {
  const { name, args } = tool;
  if (!args) return name;

  switch (name) {
    case "bash": {
      const cmd = args.command as string;
      return `$ ${cmd?.length > 35 ? cmd.slice(0, 35) + "..." : cmd}`;
    }
    case "read":
      return `Read ${args.path}`;
    case "edit":
      return `Edit ${args.path}`;
    case "write":
      return `Write ${args.path}`;
    case "glob":
      return `Glob ${args.pattern}`;
    case "grep":
      return `Grep "${args.pattern}"`;
    default: {
      const firstParam = Object.entries(args).find(([k]) =>
        ["path", "pattern", "command", "query", "url"].includes(k)
      );
      if (firstParam) {
        const val = String(firstParam[1]);
        return `${name} ${val.length > 25 ? val.slice(0, 25) + "..." : val}`;
      }
      return name;
    }
  }
}

function formatDuration(ms: number): string {
  return (ms / 1000).toFixed(1) + "s";
}

const SubagentSpinner = memo(function SubagentSpinner() {
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setFrame((f) => (f + 1) % SPINNER_FRAMES.length);
    }, 80);
    return () => clearInterval(interval);
  }, []);

  return <text fg={theme.warning}>{SPINNER_FRAMES[frame]}</text>;
});

export const Message = memo(function Message({
  role,
  content,
  toolName,
  toolParams,
  toolArgsText,
  success,
  diff,
  collapseThinking,
  collapseDiff,
  collapseSubagent,
  onToggleThinking,
  onToggleDiff,
  onToggleSubagent,
  isStreaming,
  durationMs,
  subagentTools,
  subagentFailed,
  subagentSummary,
  isSelected,
  onSelect,
}: MessageProps) {
  if (role === "thinking") {
    const caret = collapseThinking ? "▸" : "▾";
    const thinkingContent = content || "...";
    return (
      <box flexDirection="column" marginLeft={1} marginTop={1} marginBottom={1}>
        <box flexDirection="row" onMouseDown={onToggleThinking}>
          <text fg={theme.textTertiary}>Thinking{caret}</text>
        </box>
        {!collapseThinking && (
          <box
            borderStyle="single"
            border={["left"]}
            borderColor={theme.textTertiary}
            paddingLeft={1}
          >
            <text fg={theme.textTertiary} attributes={TextAttributes.ITALIC}>
              {thinkingContent}
            </text>
          </box>
        )}
      </box>
    );
  }

  // Note: subagent role is no longer used - subagents are now rendered as tool messages
  // with toolName === "subagent" for unified display

  const isPending = role === "tool" && success === undefined;
  const [pulseState, setPulseState] = useState(false);

  useEffect(() => {
    if (!isPending) return;
    const interval = setInterval(() => {
      setPulseState((prev) => !prev);
    }, 400);
    return () => clearInterval(interval);
  }, [isPending]);

  if (role === "tool") {
    const name = toolName || content;
    
    // Special rendering for subagent tools
    if (name === "subagent") {
      const tools = subagentTools || [];
      const isRunning = isStreaming === true;
      const statusIcon = isRunning ? "" : subagentFailed ? "○" : "●";
      const statusColor = isRunning ? theme.warning : subagentFailed ? theme.error : "#5AC8B8";
      const description = (toolParams as { description?: string })?.description || "subagent";
      const opsText = `[${tools.length} ops]`;
      const durationText = durationMs !== undefined ? formatDuration(durationMs) : "";
      const caret = collapseSubagent ? "▸" : "▾";
      const maxVisibleTools = 8;
      const needsScroll = tools.length > maxVisibleTools;

      return (
        <box flexDirection="column" marginLeft={2}>
          <box flexDirection="row">
            {isRunning ? <SubagentSpinner /> : <text fg={statusColor}>{statusIcon}</text>}
            <text fg={theme.textMuted}> subagent: </text>
            <text fg={theme.textMuted}>{description}</text>
            <text fg={theme.textTertiary}> {opsText}</text>
            {durationText && <text fg={theme.textTertiary}> {durationText}</text>}
          </box>
          <box flexDirection="row" marginLeft={2} onMouseDown={onToggleSubagent}>
            <text fg={theme.textTertiary}>{caret} tools</text>
          </box>
          {!collapseSubagent && needsScroll ? (
            <scrollbox height={maxVisibleTools} scrollY={true} marginLeft={2}>
              {tools.map((tool, idx) => {
                const displayText = formatSubagentToolDisplay(tool);
                const isInProgress = tool.success === undefined;
                return (
                  <box key={idx} paddingLeft={1}>
                    {isInProgress ? (
                      <text fg={theme.textMuted}>◎</text>
                    ) : (
                      <text fg={theme.textMuted}>{tool.success ? "●" : "○"}</text>
                    )}
                    <text fg={theme.textTertiary}> {displayText}</text>
                  </box>
                );
              })}
            </scrollbox>
          ) : !collapseSubagent && tools.map((tool, idx) => {
            const displayText = formatSubagentToolDisplay(tool);
            const isInProgress = tool.success === undefined;
            return (
              <box key={idx} marginLeft={2} paddingLeft={1}>
                {isInProgress ? (
                  <text fg={theme.textMuted}>◎</text>
                ) : (
                  <text fg={theme.textMuted}>{tool.success ? "●" : "○"}</text>
                )}
                <text fg={theme.textTertiary}> {displayText}</text>
              </box>
            );
          })}
        </box>
      );
    }

    const arg = formatToolArg(toolParams) || formatArgsSnippet(toolArgsText);

    let statusChar: string;
    let statusColor: string;
    if (success === undefined) {
      statusChar = pulseState ? "◯" : "◎";
      statusColor = theme.textMuted;
    } else if (success) {
      statusChar = "●";
      statusColor = "#5AC8B8"; // Slightly green cyan
    } else {
      statusChar = "○";
      statusColor = theme.error;
    }

    const showDiff = !!diff && diff.lines.length > 0;
    const diffMode = collapseDiff ? "mini" : "full";
    const diffCaret = collapseDiff ? "▸" : "▾";

    return (
      <box flexDirection="column" marginLeft={2}>
        <box flexDirection="row">
          <text fg={statusColor}>{statusChar} </text>
          <text fg={theme.textMuted}>{name}</text>
          {arg && <text fg={theme.textTertiary}> {arg}</text>}
          {showDiff && (
            <box onMouseDown={onToggleDiff}>
              <text fg={theme.textTertiary}> {diffCaret}</text>
            </box>
          )}
        </box>
        {showDiff && (
          <box marginLeft={2}>
            <DiffViewer diff={diff} showHeader={false} mode={diffMode} framed={false} />
          </box>
        )}
      </box>
    );
  }

  if (role === "user") {
    return (
      <box
        backgroundColor={theme.messageUserBg}
        borderStyle="heavy"
        border={["left"]}
        borderColor={theme.borderUser}
        paddingLeft={1}
        paddingRight={1}
        paddingTop={1}
        paddingBottom={1}
      >
        <text fg={theme.textPrimary}>{content}</text>
      </box>
    );
  }

  if (role === "assistant") {
    return (
      <box
        borderStyle="single"
        border={["left"]}
        borderColor={theme.borderAssistant}
        paddingLeft={1}
      >
        <text fg={theme.text}>{content}</text>
      </box>
    );
  }

  return (
    <box flexDirection="row">
      <text fg={theme.text}>│ </text>
      <text fg={theme.text}>{content}</text>
    </box>
  );
});
