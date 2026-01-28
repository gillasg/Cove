import React, { useEffect, useMemo, useState } from "react";
import { useKeyboard } from "@opentui/react";
import { theme } from "../theme";

function wrapTextToLines(text: string, cols: number): string[] {
  const maxCols = Math.max(20, cols - 4);
  const out: string[] = [];

  for (const rawLine of text.split("\n")) {
    if (rawLine.length === 0) {
      out.push("");
      continue;
    }

    let line = rawLine;
    while (line.length > maxCols) {
      out.push(line.slice(0, maxCols));
      line = line.slice(maxCols);
    }
    out.push(line);
  }

  return out;
}

interface MessagePagerProps {
  title: string;
  content: string;
  termRows: number;
  termCols: number;
  onClose: () => void;
}

export function MessagePager({ title, content, termRows, termCols, onClose }: MessagePagerProps) {
  const lines = useMemo(() => wrapTextToLines(content, termCols), [content, termCols]);

  const availableLines = Math.max(5, termRows - 6);
  const maxOffset = Math.max(0, lines.length - availableLines);
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    setOffset((prev) => Math.max(0, Math.min(prev, maxOffset)));
  }, [maxOffset]);

  useKeyboard((event) => {
    if (event.name === "escape" || (event.ctrl && event.name === "o")) {
      onClose();
      return;
    }

    if (event.name === "up") {
      setOffset((prev) => Math.max(0, prev - 1));
      return;
    }

    if (event.name === "down") {
      setOffset((prev) => Math.min(maxOffset, prev + 1));
      return;
    }

    if (event.ctrl && event.name === "u") {
      const step = Math.max(1, Math.floor(availableLines / 2));
      setOffset((prev) => Math.max(0, prev - step));
      return;
    }

    if (event.ctrl && event.name === "d") {
      const step = Math.max(1, Math.floor(availableLines / 2));
      setOffset((prev) => Math.min(maxOffset, prev + step));
      return;
    }

    if (event.name === "g") {
      setOffset(0);
      return;
    }

    if (event.name === "G") {
      setOffset(maxOffset);
      return;
    }
  });

  const windowLines = lines.slice(offset, offset + availableLines);
  const posLabel = lines.length <= 1 ? "" : ` ${offset + 1}-${Math.min(lines.length, offset + availableLines)}/${lines.length}`;

  return (
    <box flexDirection="column" height={Math.max(1, termRows - 1)} paddingLeft={1} paddingRight={1} paddingTop={1} paddingBottom={1}>
      <box borderStyle="double" borderColor={theme.border} flexDirection="column" paddingLeft={1} paddingRight={1}>
        <box justifyContent="space-between">
          <text fg={theme.primary}>
            <b>{title}</b>
          </text>
          <text fg={theme.textMuted}>
            {posLabel}
          </text>
        </box>

        <box flexDirection="column" marginTop={1} marginBottom={1}>
          {windowLines.map((l, i) => (
            <text key={`line-${offset + i}`}>{l}</text>
          ))}
        </box>

        <box justifyContent="space-between">
          <text fg={theme.textMuted}>Up/Down scroll | Ctrl+U/D faster | g/G top/bottom</text>
          <text fg={theme.textMuted}>Esc or Ctrl+O close</text>
        </box>
      </box>
    </box>
  );
}
