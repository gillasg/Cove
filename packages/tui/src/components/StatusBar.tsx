import React, { useEffect, useState } from "react";
import { theme, SPINNER_FRAMES } from "../theme";

interface ContextUsage {
  used: number;
  limit: number;
  percent: number;
}

interface StatusBarProps {
  model: string;
  contextUsage: ContextUsage;
  busy?: boolean;
  busyLabel?: string;
  toast?: string | null;
  collapseThinking?: boolean;
  collapseDiffs?: boolean;
  hasThinking?: boolean;
  hasDiffs?: boolean;
  planMode?: boolean;
}

function formatTokens(tokens: number): string {
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(1)}m`;
  if (tokens >= 10_000) return `${Math.round(tokens / 1_000)}k`;
  if (tokens >= 1_000) return `${(tokens / 1_000).toFixed(1)}k`;
  return String(tokens);
}

export function StatusBar({
  model,
  contextUsage,
  busy,
  busyLabel,
  toast,
  collapseThinking,
  collapseDiffs,
  hasThinking,
  hasDiffs,
  planMode,
}: StatusBarProps) {
  const modelName = model.split("/").at(-1) ?? model;
  const { used, limit } = contextUsage;

  const [frame, setFrame] = useState(0);

  useEffect(() => {
    if (!busy) {
      setFrame(0);
      return;
    }

    const id = setInterval(() => {
      setFrame((f) => (f + 1) % SPINNER_FRAMES.length);
    }, 80);
    return () => clearInterval(id);
  }, [busy]);

  return (
    <box flexDirection="row" justifyContent="space-between" paddingLeft={1} paddingRight={1} flexShrink={0}>
      <box flexDirection="row">
        {toast ? (
          <text fg={theme.textMuted}>{toast}</text>
        ) : busy && (
          <>
            <text fg={theme.textMuted}>{SPINNER_FRAMES[frame]}</text>
            <text fg={theme.textMuted}> {busyLabel ?? "Working"}</text>
          </>
        )}
      </box>
      <box flexDirection="row">
        {planMode && (
          <>
            <text fg={theme.warning}>PLAN MODE</text>
            <text fg={theme.textMuted}> │ </text>
          </>
        )}
        <text fg={theme.textMuted}>MODEL </text>
        <text fg={theme.text}>{modelName}</text>
        <text fg={theme.textMuted}> │ CTX </text>
        <text fg={theme.text}>{formatTokens(used)}/{formatTokens(limit)}</text>
        <text fg={theme.textMuted}> ({contextUsage.percent}%)</text>
      </box>
    </box>
  );
}
