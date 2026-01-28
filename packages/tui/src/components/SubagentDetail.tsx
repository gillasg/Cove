import React from "react";
import { TextAttributes } from "@opentui/core";
import { theme } from "../theme";

export interface SubagentDetailProps {
  subagent: {
    id: string;
    description: string;
    isRunning: boolean;
    tools: Array<{ name: string; args?: string; success?: boolean }>;
    output?: string;
    thinking?: string;
    failed?: boolean;
    summary?: string;
  } | null;
}

export function SubagentDetail({ subagent }: SubagentDetailProps) {
  if (!subagent) {
    return (
      <box
        flexDirection="column"
        borderStyle="single"
        border={["top"]}
        borderColor={theme.border}
        paddingLeft={1}
        paddingRight={1}
        paddingTop={1}
        paddingBottom={1}
        justifyContent="center"
        alignItems="center"
        flexGrow={1}
      >
        <text fg={theme.textTertiary}>Ctrl+S to cycle subagents</text>
      </box>
    );
  }

  const statusText = subagent.isRunning 
    ? "[running]" 
    : subagent.failed 
      ? "[failed]" 
      : "[done]";

  return (
    <box
      flexDirection="column"
      borderStyle="single"
      border={["top"]}
      borderColor={theme.border}
      flexGrow={1}
    >
      {/* Header - fixed */}
      <box paddingLeft={1} paddingRight={1} paddingTop={1}>
        <text fg={theme.text} attributes={TextAttributes.BOLD}>
          {subagent.description}
        </text>
        <text fg={theme.textTertiary}> {statusText}</text>
      </box>

      {/* Scrollable content */}
      <scrollbox
        flexGrow={1}
        scrollY={true}
        paddingLeft={1}
        paddingRight={1}
        paddingBottom={1}
      >
        {/* Tools list */}
        {subagent.tools.length > 0 && (
          <box flexDirection="column" marginTop={1}>
            <text fg={theme.textTertiary} attributes={TextAttributes.BOLD}>
              Tools ({subagent.tools.length}):
            </text>
            {subagent.tools.map((tool, idx) => {
              const statusIcon = tool.success === undefined ? "◎" : tool.success ? "●" : "○";
              return (
                <text key={idx} fg={theme.textMuted}>
                  {`  ${statusIcon} ${tool.name}${tool.args ? ` ${tool.args}` : ""}`}
                </text>
              );
            })}
          </box>
        )}

        {/* Summary */}
        {subagent.summary && (
          <box flexDirection="column" marginTop={1}>
            <text fg={theme.textTertiary} attributes={TextAttributes.BOLD}>Summary:</text>
            <text fg={theme.textMuted}>{subagent.summary}</text>
          </box>
        )}

        {/* Thinking */}
        {subagent.thinking && (
          <box flexDirection="column" marginTop={1}>
            <text fg={theme.textTertiary} attributes={TextAttributes.BOLD}>Thinking:</text>
            <text fg={theme.textTertiary}>{subagent.thinking}</text>
          </box>
        )}

        {/* Output */}
        {subagent.output && (
          <box flexDirection="column" marginTop={1}>
            <text fg={theme.textTertiary} attributes={TextAttributes.BOLD}>Output:</text>
            <text fg={theme.textMuted}>{subagent.output}</text>
          </box>
        )}
      </scrollbox>
    </box>
  );
}
