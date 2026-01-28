import React, { useEffect, useMemo, useRef, useState } from "react";
import { TextAttributes } from "@opentui/core";
import { useKeyboard } from "@opentui/react";
import { theme } from "../theme";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import {
  fetchCopilotToken,
  isGitHubDeviceTokenSuccess,
  pollGitHubDeviceToken,
  startGitHubDeviceFlow,
  type GitHubDeviceCodeResponse,
  type GitHubDeviceTokenError,
} from "@cove/core";

interface CopilotLoginProps {
  clientId: string;
  onComplete: (result: { ok: true } | { ok: false; error: string; cancelled?: boolean }) => void;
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

function formatSeconds(s: number): string {
  const v = Math.max(0, Math.floor(s));
  const m = Math.floor(v / 60);
  const r = v % 60;
  if (m <= 0) return `${r}s`;
  return `${m}m ${String(r).padStart(2, "0")}s`;
}

export function CopilotLogin({ clientId, onComplete }: CopilotLoginProps) {
  const [device, setDevice] = useState<GitHubDeviceCodeResponse | null>(null);
  const [status, setStatus] = useState<string>("Starting device login...");
  const [error, setError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [pollIntervalSec, setPollIntervalSec] = useState<number>(5);

  const onCompleteRef = useRef(onComplete);
  const secondsLeftRef = useRef<number | null>(null);
  const pollIntervalRef = useRef<number>(5);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const verificationUrl = useMemo(() => {
    if (!device) return "https://github.com/login/device";
    return device.verification_uri;
  }, [device]);

  useKeyboard((event) => {
    if (event.name === "escape") {
      onComplete({ ok: false, error: "Cancelled", cancelled: true });
    }
  });

  useEffect(() => {
    const controller = new AbortController();
    let done = false;

    (async () => {
      try {
        const d = await startGitHubDeviceFlow({
          clientId,
          scope: "read:user user:email",
          signal: controller.signal,
        });
        if (done) return;
        setDevice(d);
        setPollIntervalSec(Math.max(1, d.interval || 5));
        setSecondsLeft(d.expires_in);
        setStatus("Waiting for authorization...");
      } catch (e) {
        if (done) return;
        const msg = e instanceof Error ? e.message : String(e);
        setError(msg);
        setStatus("Failed to start device login");
      }
    })();

    return () => {
      done = true;
      controller.abort();
    };
  }, [clientId]);

  useEffect(() => {
    if (secondsLeft === null) return;
    if (secondsLeft <= 0) return;

    secondsLeftRef.current = secondsLeft;

    const t = setInterval(() => {
      setSecondsLeft((s) => {
        if (s === null) return s;
        const next = Math.max(0, s - 1);
        secondsLeftRef.current = next;
        return next;
      });
    }, 1000);

    return () => clearInterval(t);
  }, [secondsLeft]);

  useEffect(() => {
    if (!device) return;

    const controller = new AbortController();
    let cancelled = false;

    pollIntervalRef.current = pollIntervalSec;

    const pollOnce = async (): Promise<GitHubDeviceTokenError | { access_token: string; token_type: string; scope?: string }> => {
      const res = await pollGitHubDeviceToken({
        clientId,
        deviceCode: device.device_code,
        signal: controller.signal,
      });
      return res;
    };

    const loop = async () => {
      while (!cancelled) {
        const left = secondsLeftRef.current;
        if (left !== null && left <= 0) {
          setError("Device code expired. Try again.");
          onCompleteRef.current({ ok: false, error: "Device code expired" });
          return;
        }

        const result = await pollOnce();
        if (isGitHubDeviceTokenSuccess(result)) {
          try {
            setStatus("Authorized. Fetching Copilot token...");
            const copilot = await fetchCopilotToken({
              githubOAuthToken: result.access_token,
              signal: controller.signal,
            });

            const configDir = join(homedir(), ".cove");
            const envFile = join(configDir, ".env");
            if (!existsSync(configDir)) mkdirSync(configDir, { recursive: true });

            const env = readEnvFile(envFile);
            env.set("GITHUB_OAUTH_CLIENT_ID", clientId);
            env.set("GITHUB_OAUTH_TOKEN", result.access_token);
            env.set("COPILOT_TOKEN", copilot.token);
            writeEnvFile(envFile, env);

            process.env.GITHUB_OAUTH_CLIENT_ID = clientId;
            process.env.GITHUB_OAUTH_TOKEN = result.access_token;
            process.env.COPILOT_TOKEN = copilot.token;

            setStatus("Authorized. Saving token...");
            onCompleteRef.current({ ok: true });
            return;
          } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            setError(`Failed to save token: ${msg}`);
            onCompleteRef.current({ ok: false, error: `Failed to save token: ${msg}` });
            return;
          }
        }

        const code = String(result.error || "unknown");
        if (code === "authorization_pending") {
          setStatus("Waiting for authorization...");
        } else if (code === "slow_down") {
          pollIntervalRef.current = pollIntervalRef.current + 5;
          setPollIntervalSec(pollIntervalRef.current);
          setStatus("Waiting for authorization... (slowing down)");
        } else if (code === "access_denied") {
          setError("Access denied in browser.");
          onCompleteRef.current({ ok: false, error: "Access denied" });
          return;
        } else if (code === "expired_token") {
          setError("Device code expired. Try again.");
          onCompleteRef.current({ ok: false, error: "Device code expired" });
          return;
        } else {
          const desc = (result as GitHubDeviceTokenError).error_description;
          setError(desc ? `${code}: ${desc}` : `Login failed: ${code}`);
          onCompleteRef.current({ ok: false, error: desc ? `${code}: ${desc}` : code });
          return;
        }

        await new Promise((r) => setTimeout(r, pollIntervalRef.current * 1000));
      }
    };

    loop().catch((e) => {
      if (controller.signal.aborted || cancelled) return;
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
      onCompleteRef.current({ ok: false, error: msg });
    });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [device, clientId]);

  return (
    <box flexDirection="column" flexGrow={1} paddingTop={1} paddingLeft={2} paddingRight={2}>
      <text fg={theme.primary} attributes={TextAttributes.BOLD}>Login with GitHub Copilot</text>
      <text>{""}</text>

      <text fg={theme.textMuted}>Open this URL in your browser:</text>
      <text fg={theme.secondary}>{verificationUrl}</text>
      <text>{""}</text>

      <text fg={theme.textMuted}>Enter code:</text>
      <text fg={theme.text} attributes={TextAttributes.BOLD}>{device?.user_code || "---- ----"}</text>
      <text>{""}</text>

      <text fg={theme.text}>{status}</text>
      {secondsLeft !== null && <text fg={theme.textMuted}>Expires in: {formatSeconds(secondsLeft)}</text>}
      {error && <text fg={theme.error}>{error}</text>}
      <text>{""}</text>

      <text fg={theme.textMuted}>Esc to cancel</text>
    </box>
  );
}
