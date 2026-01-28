import React, { useState, useEffect } from "react";
import { useKeyboard } from "@opentui/react";
import { TextAttributes } from "@opentui/core";
import { theme } from "../theme";
import { listSessions, type SessionMetadata } from "@cove/core";

interface SessionsProps {
  onSelect: (session: SessionMetadata) => void;
  onClose: () => void;
}

export function Sessions({ onSelect, onClose }: SessionsProps) {
  const [sessions, setSessions] = useState<SessionMetadata[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    setSessions(listSessions());
  }, []);

  useKeyboard((event) => {
    if (event.name === "escape" || event.name === "q") {
      onClose();
      return;
    }

    if (event.name === "up") {
      setSelectedIndex(prev => Math.max(0, prev - 1));
      return;
    }

    if (event.name === "down") {
      setSelectedIndex(prev => Math.min(sessions.length - 1, prev + 1));
      return;
    }

    if (event.name === "return" && sessions.length > 0) {
      onSelect(sessions[selectedIndex]);
      return;
    }
  });

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString() + " " + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <box
      flexDirection="column"
      borderStyle="double"
      borderColor={theme.border}
      paddingLeft={2}
      paddingRight={2}
      paddingTop={1}
      paddingBottom={1}
    >
      <box marginBottom={1}>
        <text fg={theme.primary}><b>Sessions</b></text>
      </box>

      {sessions.length === 0 ? (
        <box>
          <text fg={theme.textMuted}>No saved sessions</text>
        </box>
      ) : (
        <box flexDirection="column">
          {sessions.slice(0, 10).map((session, i) => (
            <box key={session.id}>
              <text
                fg={i === selectedIndex ? theme.text : undefined}
                attributes={i === selectedIndex ? TextAttributes.INVERSE : TextAttributes.NONE}
              >
                {` ${session.title.slice(0, 40).padEnd(40)}  `}
              </text>
              <text fg={theme.textMuted}>{formatDate(session.updatedAt)}</text>
              <text>{"  "}</text>
              <text fg={theme.textMuted}>{session.variant}</text>
              <text>{"  "}</text>
              <text fg={theme.textMuted}>{session.modelId}</text>
            </box>
          ))}
        </box>
      )}

      <box marginTop={1}>
        <text fg={theme.textMuted}>Up/Down navigate | Enter select | Esc close</text>
      </box>
    </box>
  );
}
