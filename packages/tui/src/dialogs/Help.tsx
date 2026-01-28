import React from "react";
import { useKeyboard } from "@opentui/react";
import { theme } from "../theme";

interface HelpDialogProps {
  onClose: () => void;
}

export function HelpDialog({ onClose }: HelpDialogProps) {
  useKeyboard((event) => {
    if (event.name === "escape" || event.name === "q") {
      onClose();
    }
  });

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
        <text fg={theme.primary}><b>Help - Cove Commands</b></text>
      </box>
      
      <box marginBottom={1} flexDirection="column">
        <text fg={theme.primary}><b>General</b></text>
        <text>  /help     - Show this help</text>
        <text>  /exit     - Exit Cove</text>
        <text>  /clear    - Clear conversation</text>
      </box>

      <box marginBottom={1} flexDirection="column">
        <text fg={theme.primary}><b>Context</b></text>
        <text>  /context  - Show context usage</text>
        <text>  /compact  - Compress context</text>
      </box>

      <box marginBottom={1} flexDirection="column">
        <text fg={theme.primary}><b>Sessions</b></text>
        <text>  /sessions - List saved sessions</text>
        <text>  /save     - Save current session</text>
        <text>  /load id  - Load a session</text>
        <text>  /new      - Start new session</text>
      </box>

      <box marginBottom={1} flexDirection="column">
        <text fg={theme.primary}><b>Shell</b></text>
        <text>  !cmd      - Run shell command</text>
        <text>  !cmd &    - Run in background</text>
        <text>  /bashes   - List background shells</text>
      </box>

      <box marginTop={1}>
        <text fg={theme.textMuted}>Press Esc or q to close</text>
      </box>
    </box>
  );
}
