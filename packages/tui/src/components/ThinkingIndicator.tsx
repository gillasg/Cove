import React, { useState, useEffect } from "react";
import { theme, SPINNER_FRAMES } from "../theme";

interface ThinkingIndicatorProps {
  mode: "thinking" | "working";
  startTime: number;
}

function formatElapsed(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}m${seconds.toString().padStart(2, "0")}s`;
}

export function ThinkingIndicator({ mode, startTime }: ThinkingIndicatorProps) {
  const [frame, setFrame] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const animationInterval = setInterval(() => {
      setFrame((f) => (f + 1) % SPINNER_FRAMES.length);
      setNow(Date.now());
    }, 80);

    return () => {
      clearInterval(animationInterval);
    };
  }, []);

  const label = mode === "working" ? "Working" : "Thinking";
  const elapsed = Math.max(0, now - startTime);

  return (
    <box flexDirection="row" justifyContent="space-between" paddingLeft={1} paddingRight={1} flexShrink={0}>
      <box flexDirection="row">
        <text fg={theme.textMuted}>{SPINNER_FRAMES[frame]}</text>
        <text fg={theme.textMuted}> {label}</text>
      </box>
      <text fg={theme.textTertiary}>{formatElapsed(elapsed)}</text>
    </box>
  );
}
