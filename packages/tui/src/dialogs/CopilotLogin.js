import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from "react";
import { TextAttributes } from "@opentui/core";
import { useKeyboard } from "@opentui/react";
import { theme } from "../theme";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { isGitHubDeviceTokenSuccess, pollGitHubDeviceToken, startGitHubDeviceFlow, } from "@cove/core";
function readEnvFile(envFile) {
    const env = new Map();
    if (!existsSync(envFile))
        return env;
    const content = readFileSync(envFile, "utf-8");
    for (const line of content.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#"))
            continue;
        const eqIndex = trimmed.indexOf("=");
        if (eqIndex === -1)
            continue;
        const key = trimmed.slice(0, eqIndex).trim();
        let val = trimmed.slice(eqIndex + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1);
        }
        env.set(key, val);
    }
    return env;
}
function writeEnvFile(envFile, env) {
    const lines = [];
    for (const [k, v] of env)
        lines.push(`${k}=${v}`);
    writeFileSync(envFile, lines.join("\n") + "\n");
}
function formatSeconds(s) {
    const v = Math.max(0, Math.floor(s));
    const m = Math.floor(v / 60);
    const r = v % 60;
    if (m <= 0)
        return `${r}s`;
    return `${m}m ${String(r).padStart(2, "0")}s`;
}
export function CopilotLogin({ clientId, onComplete }) {
    const [device, setDevice] = useState(null);
    const [status, setStatus] = useState("Starting device login...");
    const [error, setError] = useState(null);
    const [secondsLeft, setSecondsLeft] = useState(null);
    const [pollIntervalSec, setPollIntervalSec] = useState(5);
    const verificationUrl = useMemo(() => {
        if (!device)
            return "https://github.com/login/device";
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
                if (done)
                    return;
                setDevice(d);
                setPollIntervalSec(Math.max(1, d.interval || 5));
                setSecondsLeft(d.expires_in);
                setStatus("Waiting for authorization...");
            }
            catch (e) {
                if (done)
                    return;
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
        if (secondsLeft === null)
            return;
        if (secondsLeft <= 0)
            return;
        const t = setInterval(() => {
            setSecondsLeft((s) => (s === null ? s : Math.max(0, s - 1)));
        }, 1000);
        return () => clearInterval(t);
    }, [secondsLeft]);
    useEffect(() => {
        if (!device)
            return;
        const controller = new AbortController();
        let cancelled = false;
        const pollOnce = async () => {
            const res = await pollGitHubDeviceToken({
                clientId,
                deviceCode: device.device_code,
                signal: controller.signal,
            });
            return res;
        };
        const loop = async () => {
            while (!cancelled) {
                if (secondsLeft !== null && secondsLeft <= 0) {
                    setError("Device code expired. Try again.");
                    onComplete({ ok: false, error: "Device code expired" });
                    return;
                }
                const result = await pollOnce();
                if (isGitHubDeviceTokenSuccess(result)) {
                    try {
                        const configDir = join(homedir(), ".cove");
                        const envFile = join(configDir, ".env");
                        if (!existsSync(configDir))
                            mkdirSync(configDir, { recursive: true });
                        const env = readEnvFile(envFile);
                        env.set("GITHUB_OAUTH_CLIENT_ID", clientId);
                        env.set("GITHUB_OAUTH_TOKEN", result.access_token);
                        env.set("COPILOT_TOKEN", result.access_token);
                        writeEnvFile(envFile, env);
                        process.env.GITHUB_OAUTH_CLIENT_ID = clientId;
                        process.env.GITHUB_OAUTH_TOKEN = result.access_token;
                        process.env.COPILOT_TOKEN = result.access_token;
                        setStatus("Authorized. Saving token...");
                        onComplete({ ok: true });
                        return;
                    }
                    catch (e) {
                        const msg = e instanceof Error ? e.message : String(e);
                        setError(`Failed to save token: ${msg}`);
                        onComplete({ ok: false, error: `Failed to save token: ${msg}` });
                        return;
                    }
                }
                const code = String(result.error || "unknown");
                if (code === "authorization_pending") {
                    setStatus("Waiting for authorization...");
                }
                else if (code === "slow_down") {
                    setPollIntervalSec((s) => s + 5);
                    setStatus("Waiting for authorization... (slowing down)");
                }
                else if (code === "access_denied") {
                    setError("Access denied in browser.");
                    onComplete({ ok: false, error: "Access denied" });
                    return;
                }
                else if (code === "expired_token") {
                    setError("Device code expired. Try again.");
                    onComplete({ ok: false, error: "Device code expired" });
                    return;
                }
                else {
                    const desc = result.error_description;
                    setError(desc ? `${code}: ${desc}` : `Login failed: ${code}`);
                    onComplete({ ok: false, error: desc ? `${code}: ${desc}` : code });
                    return;
                }
                await new Promise((r) => setTimeout(r, pollIntervalSec * 1000));
            }
        };
        loop().catch((e) => {
            const msg = e instanceof Error ? e.message : String(e);
            setError(msg);
            onComplete({ ok: false, error: msg });
        });
        return () => {
            cancelled = true;
            controller.abort();
        };
    }, [device, clientId, pollIntervalSec, secondsLeft, onComplete]);
    return (_jsxs("box", { flexDirection: "column", flexGrow: 1, paddingTop: 1, paddingLeft: 2, paddingRight: 2, children: [_jsx("text", { fg: theme.primary, attributes: TextAttributes.BOLD, children: "Login with GitHub Copilot" }), _jsx("text", { children: "" }), _jsx("text", { fg: theme.textMuted, children: "Open this URL in your browser:" }), _jsx("text", { fg: theme.secondary, children: verificationUrl }), _jsx("text", { children: "" }), _jsx("text", { fg: theme.textMuted, children: "Enter code:" }), _jsx("text", { fg: theme.text, attributes: TextAttributes.BOLD, children: device?.user_code || "---- ----" }), _jsx("text", { children: "" }), _jsx("text", { fg: theme.text, children: status }), secondsLeft !== null && _jsxs("text", { fg: theme.textMuted, children: ["Expires in: ", formatSeconds(secondsLeft)] }), error && _jsx("text", { fg: theme.error, children: error }), _jsx("text", { children: "" }), _jsx("text", { fg: theme.textMuted, children: "Esc to cancel" })] }));
}
