import React, { useMemo } from "react";

import { Message } from "./Message";

import type { DiffInfo } from "@cove/core";

interface SubagentTool {
  name: string;
  args?: Record<string, unknown>;
  success?: boolean;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "tool" | "thinking" | "subagent";
  content: string;
  toolName?: string;
  toolParams?: Record<string, unknown>;
  toolArgsText?: string;
  success?: boolean;
  diff?: DiffInfo;
  isStreaming?: boolean;
  durationMs?: number;
  outputPreview?: string;
  // Subagent fields
  subagentId?: string;
  subagentTools?: SubagentTool[];
  subagentFailed?: boolean;
  subagentSummary?: string;
}

interface ToolDraft {
  index: number;
  name?: string;
  argsText?: string;
}

interface ChatProps {
  messages: ChatMessage[];
  toolDrafts?: ToolDraft[];
  collapseAllDiffs?: boolean;
  collapseAllThinking?: boolean;
  collapseAllSubagents?: boolean;
  collapsedThinkingIds?: Set<string>;
  collapsedDiffIds?: Set<string>;
  collapsedSubagentIds?: Set<string>;
  onToggleThinking?: (id: string) => void;
  onToggleDiff?: (id: string) => void;
  onToggleSubagent?: (id: string) => void;
  selectedSubagentId?: string | null;
  onSubagentSelect?: (id: string) => void;
}

export function Chat({
  messages,
  toolDrafts,
  collapseAllDiffs,
  collapseAllThinking,
  collapseAllSubagents,
  collapsedThinkingIds,
  collapsedDiffIds,
  collapsedSubagentIds,
  onToggleThinking,
  onToggleDiff,
  onToggleSubagent,
  selectedSubagentId,
  onSubagentSelect,
}: ChatProps) {
  const showToolDrafts = useMemo(() => toolDrafts && toolDrafts.length > 0, [toolDrafts]);

  const renderedToolDrafts = useMemo(() => 
    toolDrafts?.map((t) => (
      <Message
        key={`tool-draft-${t.index}`}
        role="tool"
        content={t.name || "tool"}
        toolName={t.name}
        toolArgsText={t.argsText}
      />
    )),
    [toolDrafts]
  );

  // Compute effective collapsed state for each message
  const isThinkingCollapsed = (id: string) => {
    const individualToggled = collapsedThinkingIds?.has(id) ?? false;
    return collapseAllThinking ? !individualToggled : individualToggled;
  };

  const isDiffCollapsed = (id: string) => {
    const individualToggled = collapsedDiffIds?.has(id) ?? false;
    return collapseAllDiffs ? !individualToggled : individualToggled;
  };

  const isSubagentCollapsed = (id: string) => {
    const individualToggled = collapsedSubagentIds?.has(id) ?? false;
    return collapseAllSubagents ? !individualToggled : individualToggled;
  };

  return (
    <box flexDirection="column" flexGrow={1} flexShrink={1} minHeight={0} paddingLeft={1} paddingRight={1}>
      <scrollbox flexGrow={1} flexShrink={1} minHeight={0} scrollY={true} stickyScroll={true} stickyStart="bottom">
        {messages.map((msg, i) => {
          const nextMsg = messages[i + 1];
          const isThinking = msg.role === "thinking";
          const isTool = msg.role === "tool";
          const nextIsTool = nextMsg?.role === "tool";
          const nextIsThinking = nextMsg?.role === "thinking";

          // Keep contiguous tool calls grouped, but add spacing after the last tool
          // before regular assistant/user messages.
          const noMargin =
            i === messages.length - 1 ||
            isThinking ||
            nextIsThinking ||
            (isTool && nextIsTool);
          return (
            <box
              key={msg.id}
              flexDirection="column"
              marginBottom={noMargin ? 0 : 1}
            >
              <Message
                {...msg}
                collapseThinking={isThinkingCollapsed(msg.id)}
                collapseDiff={isDiffCollapsed(msg.id)}
                collapseSubagent={isSubagentCollapsed(msg.id)}
                onToggleThinking={onToggleThinking ? () => onToggleThinking(msg.id) : undefined}
                onToggleDiff={onToggleDiff ? () => onToggleDiff(msg.id) : undefined}
                onToggleSubagent={onToggleSubagent ? () => onToggleSubagent(msg.id) : undefined}
                isSelected={msg.subagentId === selectedSubagentId}
                onSelect={msg.subagentId && onSubagentSelect ? () => onSubagentSelect(msg.subagentId!) : undefined}
              />
            </box>
          );
        })}
      </scrollbox>

      {showToolDrafts && (
        <box flexDirection="column" marginLeft={1} minHeight={1}>
          {renderedToolDrafts}
        </box>
      )}
    </box>
  );
}
