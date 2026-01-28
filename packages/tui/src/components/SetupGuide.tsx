import React from "react";
import { TextAttributes } from "@opentui/core";
import { theme } from "../theme";

interface SetupGuideProps {
  configDir: string;
}

export function SetupGuide({ configDir }: SetupGuideProps) {
  return (
    <box flexDirection="column" flexGrow={1} paddingTop={1}>
      <text fg={theme.primary} attributes={TextAttributes.BOLD}>Welcome to Cove</text>
      <text>{""}</text>
      <text fg={theme.text}>No API keys configured. To get started:</text>
      <text>{""}</text>
      
      <text fg={theme.primary} attributes={TextAttributes.BOLD}>1. Create a config file:</text>
      <text fg={theme.textMuted}>   {configDir}/.env</text>
      <text>{""}</text>
      
      <text fg={theme.primary} attributes={TextAttributes.BOLD}>2. Add your API key(s):</text>
      <text>{""}</text>
      
      <text fg={theme.text}>   GLM (recommended):</text>
      <text fg={theme.secondary}>   GLM_API_KEY=your-key-here</text>
      <text fg={theme.textMuted}>   Get one at: https://open.bigmodel.cn</text>
      <text>{""}</text>
      
      <text fg={theme.text}>   OpenAI:</text>
      <text fg={theme.secondary}>   OPENAI_API_KEY=sk-...</text>
      <text fg={theme.textMuted}>   Get one at: https://platform.openai.com</text>
      <text>{""}</text>
      
      <text fg={theme.text}>   Anthropic:</text>
      <text fg={theme.secondary}>   ANTHROPIC_API_KEY=sk-ant-...</text>
      <text fg={theme.textMuted}>   Get one at: https://console.anthropic.com</text>
      <text>{""}</text>
      
      <text fg={theme.text}>   Google (Gemini):</text>
      <text fg={theme.secondary}>   GEMINI_API_KEY=...</text>
      <text fg={theme.textMuted}>   Get one at: https://aistudio.google.com</text>
      <text>{""}</text>
      
      <text fg={theme.primary} attributes={TextAttributes.BOLD}>3. Restart Cove</text>
      <text>{""}</text>
      
      <text fg={theme.textMuted}>Or set the environment variable directly:</text>
      <text fg={theme.secondary}>   export GLM_API_KEY=your-key-here</text>
    </box>
  );
}
