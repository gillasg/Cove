import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState, useEffect } from "react";
import { theme, SPINNER_FRAMES } from "../theme";
function formatElapsed(ms) {
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}m${seconds.toString().padStart(2, "0")}s`;
}
export function ThinkingIndicator({ mode, startTime }) {
    const [frame, setFrame] = useState(0);
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const animationInterval = setInterval(() => {
            setFrame((f) => (f + 1) % SPINNER_FRAMES.length);
            setNow(Date.now());
        }, 80);
        return () => {
            clearInterval(animationInterval);
        };
    }, []);
    const label = mode === "working" ? "Working" : "Thinking";
    const elapsed = Math.max(0, now - startTime);
    return (_jsxs("box", { flexDirection: "row", justifyContent: "space-between", paddingLeft: 1, paddingRight: 1, flexShrink: 0, children: [_jsxs("box", { flexDirection: "row", children: [_jsx("text", { fg: theme.textMuted, children: SPINNER_FRAMES[frame] }), _jsxs("text", { fg: theme.textMuted, children: [" ", label] })] }), _jsx("text", { fg: theme.textTertiary, children: formatElapsed(elapsed) })] }));
}
