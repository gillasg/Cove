import React, { useState, useEffect, memo } from "react";
import { TextAttributes } from "@opentui/core";
import { theme, SPINNER_FRAMES } from "../theme";

interface SubagentListProps {
  subagents: Array<{
    id: string;
    description: string;
    isRunning: boolean;
    failed?: boolean;
    duration?: number;
  }>;
  selectedId: string | null;
  onSelect: (id: string) => void;
}

function formatDuration(ms: number): string {
  return (ms / 1000).toFixed(1) + "s";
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

function getStatusIcon(isRunning: boolean, failed?: boolean): string {
  if (isRunning) return "";  // Will use spinner
  if (failed) return "○";
  return "●";
}

export function SubagentList({ subagents, selectedId, onSelect: _onSelect }: SubagentListProps) {
  if (subagents.length === 0) return null;

  return (
    <box
      flexDirection="column"
      borderStyle="single"
      border={["bottom"]}
      borderColor={theme.border}
      paddingLeft={1}
      paddingRight={1}
      paddingTop={1}
      paddingBottom={1}
    >
      <box marginBottom={1}>
        <text fg={theme.textMuted} attributes={TextAttributes.BOLD}>
          SUBAGENTS
        </text>
      </box>

      {subagents.map((subagent) => {
        const isSelected = subagent.id === selectedId;
        const truncatedDesc = subagent.description.length > 35
          ? subagent.description.slice(0, 32) + "..."
          : subagent.description;
        const durationText = subagent.duration !== undefined
          ? ` ${formatDuration(subagent.duration)}`
          : "";

        return (
          <box key={subagent.id}>
            <text fg={isSelected ? theme.primary : theme.textTertiary}>
              {isSelected ? "▸ " : "  "}
            </text>
            {subagent.isRunning ? (
              <BrailleSpinner />
            ) : (
              <text fg={theme.textMuted}>{getStatusIcon(subagent.isRunning, subagent.failed)} </text>
            )}
            <text
              fg={isSelected ? theme.text : theme.textMuted}
              attributes={isSelected ? TextAttributes.BOLD : TextAttributes.NONE}
            >
              {subagent.isRunning ? " " : ""}{truncatedDesc}
            </text>
            <text fg={theme.textTertiary}>{durationText}</text>
          </box>
        );
      })}
    </box>
  );
}
