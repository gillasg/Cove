import React, { useEffect, useState } from "react";
import { TextAttributes } from "@opentui/core";
import { useKeyboard, useRenderer } from "@opentui/react";
import { theme } from "../theme";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

interface GitHubClientIdInputProps {
  onComplete: (result: { ok: true; clientId: string } | { ok: false; cancelled?: boolean; error?: string }) => void;
}

function readEnvFile(envFile: string): Map<string, string> {
  const env = new Map<string, string>();
  if (!existsSync(envFile)) return env;
  const content = readFileSync(envFile, "utf-8");
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let val = trimmed.slice(eqIndex + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    env.set(key, val);
  }
  return env;
}

function writeEnvFile(envFile: string, env: Map<string, string>) {
  const lines: string[] = [];
  for (const [k, v] of env) lines.push(`${k}=${v}`);
  writeFileSync(envFile, lines.join("\n") + "\n");
}

export function GitHubClientIdInput({ onComplete }: GitHubClientIdInputProps) {
  const [clientId, setClientId] = useState(process.env.GITHUB_OAUTH_CLIENT_ID || "");
  const [error, setError] = useState<string | null>(null);
  const renderer = useRenderer();

  useEffect(() => {
    const handlePaste = (event: { text: string }) => {
      setClientId((v) => v + event.text);
    };

    const keyInput = renderer.keyInput as unknown as {
      on(event: "paste", handler: (e: { text: string }) => void): void;
      off(event: "paste", handler: (e: { text: string }) => void): void;
    };
    keyInput.on("paste", handlePaste);
    return () => keyInput.off("paste", handlePaste);
  }, [renderer]);

  const save = (value: string) => {
    try {
      const v = value.trim();
      if (!v) {
        setError("Client ID cannot be empty");
        return;
      }

      const configDir = join(homedir(), ".cove");
      const envFile = join(configDir, ".env");
      if (!existsSync(configDir)) mkdirSync(configDir, { recursive: true });

      const env = readEnvFile(envFile);
      env.set("GITHUB_OAUTH_CLIENT_ID", v);
      writeEnvFile(envFile, env);

      process.env.GITHUB_OAUTH_CLIENT_ID = v;
      onComplete({ ok: true, clientId: v });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
      onComplete({ ok: false, error: msg });
    }
  };

  useKeyboard((event) => {
    const seq = (event as unknown as { sequence?: string }).sequence;

    if (event.name === "escape" || seq === "\u001b") {
      onComplete({ ok: false, cancelled: true });
      return;
    }

    if (event.name === "return" || seq === "\r" || seq === "\n") {
      save(clientId);
      return;
    }

    if (event.name === "backspace" || seq === "\b" || seq === "\x7f") {
      setClientId((v) => v.slice(0, -1));
      return;
    }

    if (!event.ctrl && !event.option && seq) {
      if (!/[\x00-\x1F\x7F]/.test(seq)) {
        setClientId((v) => v + seq);
      }
      return;
    }

    const char = event.name.length === 1 ? event.name : event.name === "space" ? " " : null;
    if (char && !event.ctrl && !event.option) {
      setClientId((v) => v + char);
    }
  });

  return (
    <box flexDirection="column" flexGrow={1} paddingTop={1} paddingLeft={2} paddingRight={2}>
      <text fg={theme.primary} attributes={TextAttributes.BOLD}>GitHub OAuth Client ID</text>
      <text>{""}</text>

      <text fg={theme.textMuted}>Create/find your GitHub OAuth App client ID at:</text>
      <text fg={theme.secondary}>https://github.com/settings/developers</text>
      <text>{""}</text>

      <text fg={theme.text}>Enter client ID:</text>
      <text>{""}</text>
      <box flexDirection="row">
        <text fg={theme.primary}>{"> "}</text>
        <text fg={theme.text}>{clientId || " "}</text>
        <text fg={theme.primary}>_</text>
      </box>

      <text>{""}</text>
      {error && <text fg={theme.error}>{error}</text>}
      <text fg={theme.textMuted}>Enter to save, Esc to cancel</text>
    </box>
  );
}
