import React from "react";
import { TextAttributes } from "@opentui/core";
import { useKeyboard } from "@opentui/react";
import { theme } from "../theme";

interface AuthSetupProps {
  onComplete: () => void;
}

export function AuthSetup({ onComplete }: AuthSetupProps) {
  useKeyboard((event) => {
    if (event.name === "return" || event.name === "space") {
      onComplete();
    }
  });

  return (
    <box flexDirection="column" flexGrow={1} paddingTop={2} paddingLeft={2} paddingRight={2}>
      <text fg={theme.primary} attributes={TextAttributes.BOLD}>Welcome to Cove</text>
      <text>{""}</text>
      <text fg={theme.text}>To get started:</text>
      <text>{""}</text>
      <text fg={theme.textMuted}>  1. Type <text fg={theme.secondary}>/connect</text> and choose a provider</text>
      <text fg={theme.textMuted}>  2. When prompted, enter your API key</text>
      <text fg={theme.textMuted}>  3. Type <text fg={theme.secondary}>/models</text> to change model</text>
      <text fg={theme.textMuted}>  4. Start chatting with Cove</text>
      <text>{""}</text>
      <text fg={theme.textMuted}>Press Enter to continue...</text>
    </box>
  );
}
