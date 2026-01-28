import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { TextAttributes } from "@opentui/core";
import { useKeyboard, useRenderer } from "@opentui/react";
import { theme } from "../theme";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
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
export function GitHubClientIdInput({ onComplete }) {
    const [clientId, setClientId] = useState(process.env.GITHUB_OAUTH_CLIENT_ID || "");
    const [error, setError] = useState(null);
    const renderer = useRenderer();
    useEffect(() => {
        const handlePaste = (event) => {
            setClientId((v) => v + event.text);
        };
        const keyInput = renderer.keyInput;
        keyInput.on("paste", handlePaste);
        return () => keyInput.off("paste", handlePaste);
    }, [renderer]);
    const save = (value) => {
        try {
            const v = value.trim();
            if (!v) {
                setError("Client ID cannot be empty");
                return;
            }
            const configDir = join(homedir(), ".cove");
            const envFile = join(configDir, ".env");
            if (!existsSync(configDir))
                mkdirSync(configDir, { recursive: true });
            const env = readEnvFile(envFile);
            env.set("GITHUB_OAUTH_CLIENT_ID", v);
            writeEnvFile(envFile, env);
            process.env.GITHUB_OAUTH_CLIENT_ID = v;
            onComplete({ ok: true, clientId: v });
        }
        catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            setError(msg);
            onComplete({ ok: false, error: msg });
        }
    };
    useKeyboard((event) => {
        const seq = event.sequence;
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
    return (_jsxs("box", { flexDirection: "column", flexGrow: 1, paddingTop: 1, paddingLeft: 2, paddingRight: 2, children: [_jsx("text", { fg: theme.primary, attributes: TextAttributes.BOLD, children: "GitHub OAuth Client ID" }), _jsx("text", { children: "" }), _jsx("text", { fg: theme.textMuted, children: "Create/find your GitHub OAuth App client ID at:" }), _jsx("text", { fg: theme.secondary, children: "https://github.com/settings/developers" }), _jsx("text", { children: "" }), _jsx("text", { fg: theme.text, children: "Enter client ID:" }), _jsx("text", { children: "" }), _jsxs("box", { flexDirection: "row", children: [_jsx("text", { fg: theme.primary, children: "> " }), _jsx("text", { fg: theme.text, children: clientId || " " }), _jsx("text", { fg: theme.primary, children: "_" })] }), _jsx("text", { children: "" }), error && _jsx("text", { fg: theme.error, children: error }), _jsx("text", { fg: theme.textMuted, children: "Enter to save, Esc to cancel" })] }));
}
