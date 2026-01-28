import React, { useState, useEffect, memo } from "react";
import { theme, SPINNER_FRAMES } from "../theme";

export interface SubagentTool {
  name: string;
  args?: Record<string, unknown>;
  success?: boolean;
}

export interface SubagentPanelProps {
  description: string;
  tools: SubagentTool[];
  isRunning: boolean;
  isCollapsed: boolean;
  onToggle: () => void;
  duration?: number;
  onClick?: () => void;
  isSelected?: boolean;
  compact?: boolean;
}

const BrailleSpinner = memo(function BrailleSpinner() {
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setFrame((f) => (f + 1) % SPINNER_FRAMES.length);
    }, 80);
    return () => clearInterval(interval);
  }, []);

  return <text fg={theme.textMuted}>{SPINNER_FRAMES[frame]}</text>;
});

function formatDuration(ms: number): string {
  return (ms / 1000).toFixed(1) + "s";
}

function formatToolDisplay(tool: SubagentTool): string {
  const { name, args } = tool;
  if (!args) return name;

  switch (name) {
    case "bash": {
      const cmd = args.command as string;
      return `$ ${cmd?.length > 40 ? cmd.slice(0, 40) + "..." : cmd}`;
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
      return `Grep "${args.pattern}" ${args.path || "."}`;
    default: {
      const firstParam = Object.entries(args).find(([k]) =>
        ["path", "pattern", "command", "query", "url"].includes(k)
      );
      if (firstParam) {
        const val = String(firstParam[1]);
        return `${name} ${val.length > 30 ? val.slice(0, 30) + "..." : val}`;
      }
      return name;
    }
  }
}

export function SubagentPanel({
  description,
  tools,
  isRunning,
  isCollapsed,
  onToggle: _onToggle,
  duration,
  onClick: _onClick,
  isSelected,
  compact: _compact = true,
}: SubagentPanelProps) {
  const truncatedDesc = description.length > 40
    ? description.slice(0, 37) + "..."
    : description;

  const borderColor = isSelected ? theme.borderFocus : theme.panelSeparator;
  const opsText = `[${tools.length} ops]`;
  const durationText = duration !== undefined ? formatDuration(duration) : "";

  // Status: ◎ running, ● done, ○ idle (all monochrome)
  const statusIcon = isRunning ? "◎" : tools.length > 0 ? "●" : "○";

  // Finished + collapsed: single compact line
  if (!isRunning && isCollapsed) {
    return (
      <box
        borderStyle="single"
        border={["left"]}
        borderColor={borderColor}
        paddingLeft={1}
      >
        <text fg={theme.textMuted}>{statusIcon} </text>
        <text fg={theme.textMuted}>{truncatedDesc}</text>
        <text fg={theme.textTertiary}> {opsText}</text>
        {durationText && <text fg={theme.textTertiary}> {durationText}</text>}
      </box>
    );
  }

  // Expanded view
  if (!isCollapsed) {
    return (
      <box
        flexDirection="column"
        borderStyle="single"
        border={["left"]}
        borderColor={borderColor}
        paddingLeft={1}
      >
        <box>
          {isRunning ? <BrailleSpinner /> : <text fg={theme.textMuted}>{statusIcon}</text>}
          <text fg={theme.textMuted}> {truncatedDesc}</text>
          <text fg={theme.textTertiary}> {opsText}</text>
          {durationText && <text fg={theme.textTertiary}> {durationText}</text>}
        </box>

        {tools.map((tool, idx) => {
          const displayText = formatToolDisplay(tool);
          const isInProgress = tool.success === undefined;

          return (
            <box key={idx} paddingLeft={1}>
              {isInProgress ? (
                <text fg={theme.textMuted}>◎</text>
              ) : (
                <text fg={theme.textMuted}>
                  {tool.success ? "●" : "○"}
                </text>
              )}
              <text fg={theme.textTertiary}> {displayText}</text>
            </box>
          );
        })}
      </box>
    );
  }

  // Running + compact: show header + current tool
  const lastTool = tools.length > 0 ? tools[tools.length - 1] : null;
  const lastToolDisplay = lastTool ? formatToolDisplay(lastTool) : null;

  return (
    <box
      flexDirection="column"
      borderStyle="single"
      border={["left"]}
      borderColor={borderColor}
      paddingLeft={1}
    >
      <box>
        <BrailleSpinner />
        <text fg={theme.textMuted}> {truncatedDesc}</text>
        <text fg={theme.textTertiary}> {opsText}</text>
      </box>

      {lastToolDisplay && (
        <box paddingLeft={1}>
          <text fg={theme.textMuted}>◎</text>
          <text fg={theme.textTertiary}> {lastToolDisplay}</text>
        </box>
      )}
    </box>
  );
}
