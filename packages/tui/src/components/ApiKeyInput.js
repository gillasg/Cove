import { jsxs as _jsxs, jsx as _jsx } from "react/jsx-runtime";
import { useState, useEffect } from "react";
import { TextAttributes } from "@opentui/core";
import { useKeyboard, useRenderer } from "@opentui/react";
import { theme } from "../theme";
import { existsSync, writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
const PROVIDER_CONFIG = {
    openai: { envKey: "OPENAI_API_KEY", url: "https://platform.openai.com/api-keys" },
    anthropic: { envKey: "ANTHROPIC_API_KEY", url: "https://console.anthropic.com/settings/keys" },
    google: { envKey: "GEMINI_API_KEY", url: "https://aistudio.google.com/apikey" },
    glm: { envKey: "GLM_API_KEY", url: "https://open.bigmodel.cn/usercenter/apikeys" },
    deepseek: { envKey: "DEEPSEEK_API_KEY", url: "https://platform.deepseek.com/api_keys" },
};
export function ApiKeyInput({ provider, onComplete }) {
    const [apiKey, setApiKey] = useState("");
    const [error, setError] = useState(null);
    const renderer = useRenderer();
    const config = PROVIDER_CONFIG[provider];
    // Handle paste events
    useEffect(() => {
        const handlePaste = (event) => {
            setApiKey(k => k + event.text);
        };
        const keyInput = renderer.keyInput;
        keyInput.on("paste", handlePaste);
        return () => {
            keyInput.off("paste", handlePaste);
        };
    }, [renderer]);
    useKeyboard((event) => {
        const seq = event.sequence;
        if (event.name === "escape" || seq === "\u001b") {
            onComplete(false);
            return;
        }
        if (event.name === "return" || seq === "\r" || seq === "\n") {
            if (!config) {
                setError(`Unknown provider: ${provider}`);
                return;
            }
            const v = apiKey.trim();
            if (!v) {
                setError("API key cannot be empty");
                return;
            }
            saveApiKey(config.envKey, v);
            return;
        }
        if (event.name === "backspace" || seq === "\b" || seq === "\x7f") {
            setApiKey(k => k.slice(0, -1));
            return;
        }
        // Use event.sequence for text input (handles -, _, and paste)
        if (!event.ctrl && !event.option && seq) {
            // Ignore control chars, accept everything else (including punctuation)
            if (!/[\x00-\x1F\x7F]/.test(seq)) {
                setApiKey(k => k + seq);
            }
            return;
        }
        // Fallback for single char names
        const char = event.name.length === 1 ? event.name : (event.name === "space" ? " " : null);
        if (char && !event.ctrl && !event.option) {
            setApiKey(k => k + char);
        }
    });
    function saveApiKey(envKey, value) {
        try {
            const configDir = join(homedir(), ".cove");
            const envFile = join(configDir, ".env");
            if (!existsSync(configDir)) {
                mkdirSync(configDir, { recursive: true });
            }
            // Read existing env file
            const env = new Map();
            if (existsSync(envFile)) {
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
                    if ((val.startsWith('"') && val.endsWith('"')) ||
                        (val.startsWith("'") && val.endsWith("'"))) {
                        val = val.slice(1, -1);
                    }
                    env.set(key, val);
                }
            }
            // Add/update the key
            env.set(envKey, value);
            // Write back
            const lines = [];
            for (const [k, v] of env) {
                lines.push(`${k}=${v}`);
            }
            writeFileSync(envFile, lines.join("\n") + "\n");
            // Also set in current process
            process.env[envKey] = value;
            onComplete(true);
        }
        catch (e) {
            setError(`Failed to save: ${e.message}`);
        }
    }
    // Mask the key for display
    const maskedKey = apiKey.length > 8
        ? apiKey.slice(0, 4) + "*".repeat(apiKey.length - 8) + apiKey.slice(-4)
        : "*".repeat(apiKey.length);
    return (_jsxs("box", { flexDirection: "column", flexGrow: 1, paddingTop: 1, paddingLeft: 2, paddingRight: 2, children: [_jsxs("text", { fg: theme.primary, attributes: TextAttributes.BOLD, children: ["Configure ", provider] }), _jsx("text", { children: "" }), _jsx("text", { fg: theme.textMuted, children: "Get your API key at:" }), _jsx("text", { fg: theme.secondary, children: config?.url || "provider docs" }), _jsx("text", { children: "" }), _jsx("text", { fg: theme.text, children: "Enter your API key:" }), _jsx("text", { children: "" }), _jsxs("box", { flexDirection: "row", children: [_jsx("text", { fg: theme.primary, children: "> " }), _jsx("text", { fg: theme.text, children: maskedKey || " " }), _jsx("text", { fg: theme.primary, children: "_" })] }), _jsx("text", { children: "" }), error && _jsx("text", { fg: theme.error, children: error }), _jsx("text", { fg: theme.textMuted, children: "Enter to save, Esc to cancel" })] }));
}
