const MAX_OUTPUT = 30 * 1024;
const HALF = 15 * 1024;
const TIMEOUT_MS = 30_000;
function truncate(text) {
    if (text.length <= MAX_OUTPUT)
        return text;
    return text.slice(0, HALF) + "\n\n[...truncated...]\n\n" + text.slice(-HALF);
}
export const bashTool = {
    name: "bash",
    description: "Execute a shell command and return its output.",
    inputSchema: {
        type: "object",
        properties: {
            command: { type: "string", description: "Shell command to execute" },
        },
        required: ["command"],
    },
    async execute(input, ctx) {
        const { command } = input;
        if (ctx.abortSignal?.aborted) {
            return { ok: false, error: "Command aborted before execution" };
        }
        // Use workspace as cwd if set, otherwise use ctx.cwd
        const workingDir = ctx.workspace ?? ctx.cwd;
        const isWindows = process.platform === "win32";
        const shellArgs = isWindows
            ? ["powershell", "-Command", command]
            : ["bash", "-c", command];
        const proc = Bun.spawn(shellArgs, {
            cwd: workingDir,
            stdout: "pipe",
            stderr: "pipe",
        });
        const abortHandler = () => {
            try {
                // Kill process group on Unix to terminate child processes too
                if (process.platform !== "win32" && proc.pid) {
                    process.kill(-proc.pid, "SIGKILL");
                }
                else {
                    proc.kill("SIGKILL");
                }
            }
            catch {
                proc.kill();
            }
        };
        ctx.abortSignal?.addEventListener("abort", abortHandler);
        const timeout = setTimeout(() => abortHandler(), TIMEOUT_MS);
        try {
            // Check if already aborted
            if (ctx.abortSignal?.aborted) {
                abortHandler();
                throw new Error("Command aborted");
            }
            let stdoutText = "";
            let stderrText = "";
            const decoder = new TextDecoder();
            let lastEmitTime = 0;
            const EMIT_INTERVAL_MS = 500;
            const emitPreview = (combined) => {
                if (!ctx.onToolOutput)
                    return;
                const lines = combined.trim().split("\n");
                const preview = lines.slice(-3).join("\n");
                ctx.onToolOutput(preview);
            };
            // Read stdout in chunks
            const readStream = async (stream, accumulator, isStdout) => {
                const reader = stream.getReader();
                try {
                    while (true) {
                        const { done, value } = await reader.read();
                        if (done)
                            break;
                        const chunk = decoder.decode(value, { stream: true });
                        accumulator.text += chunk;
                        // Emit preview periodically
                        const now = Date.now();
                        if (now - lastEmitTime >= EMIT_INTERVAL_MS) {
                            lastEmitTime = now;
                            emitPreview(stdoutText + stderrText);
                        }
                    }
                }
                finally {
                    reader.releaseLock();
                }
            };
            const stdoutAcc = { text: "" };
            const stderrAcc = { text: "" };
            // Read both streams, updating accumulators
            await Promise.all([
                readStream(proc.stdout, stdoutAcc, true).then(() => { stdoutText = stdoutAcc.text; }),
                readStream(proc.stderr, stderrAcc, false).then(() => { stderrText = stderrAcc.text; }),
            ]);
            // Final preview emit
            emitPreview(stdoutText + stderrText);
            clearTimeout(timeout);
            ctx.abortSignal?.removeEventListener("abort", abortHandler);
            const exitCode = await proc.exited;
            const output = (stdoutText + stderrText).trim();
            if (exitCode !== 0) {
                return { ok: false, error: truncate(output || `Exit code: ${exitCode}`) };
            }
            return { ok: true, output: truncate(output) };
        }
        catch (e) {
            clearTimeout(timeout);
            ctx.abortSignal?.removeEventListener("abort", abortHandler);
            return { ok: false, error: `Command failed: ${e}` };
        }
    },
};
