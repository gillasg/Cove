import { createLLMClient } from "./llm/router";
import { defaultModelForProvider, getDefaultModel, getModelById, resolveModelId, } from "./llm/models";
import { Logger } from "./utils/Logger";
import { truncateToolOutput } from "./utils/truncate";
import { Semaphore } from "./utils/Semaphore";
import { smartCompact, rebuildFromCompacted } from "./context/compaction";
const DEFAULT_CONTEXT_LIMIT = 128_000;
const CHARS_PER_TOKEN = 4;
const DEFAULT_TOOL_OUTPUT_MAX = 8000;
const DEFAULT_MAX_PARALLEL_TOOLS = 4;
export class AbortError extends Error {
    partialText;
    constructor(partialText) {
        super("Response aborted");
        this.partialText = partialText;
        this.name = "AbortError";
    }
}
export class Agent {
    llm;
    tools;
    toolMap;
    conversation;
    providerScope;
    currentModelId;
    workspace;
    tracer;
    subagentPrompt;
    /** Actual token count from last LLM response (if available) */
    lastTokenCount;
    constructor(tools, prompt, options) {
        this.tools = tools;
        this.toolMap = new Map(tools.map((t) => [t.name, t]));
        this.providerScope = getDefaultModel().provider;
        this.currentModelId = options?.modelId ?? getDefaultModel().id;
        this.workspace = options?.workspace;
        this.tracer = options?.tracer;
        this.subagentPrompt = options?.subagentPrompt;
        this.llm = createLLMClient(this.currentModelId);
        this.conversation = [{ role: "system", content: prompt }];
    }
    getWorkspace() {
        return this.workspace;
    }
    setWorkspace(workspace) {
        this.workspace = workspace;
    }
    getTracer() {
        return this.tracer;
    }
    setTracer(tracer) {
        this.tracer = tracer;
    }
    getContextUsage() {
        // Use actual token count if available from last response
        if (this.lastTokenCount !== undefined) {
            const model = getModelById(this.currentModelId);
            const contextLimit = model?.contextWindow ?? DEFAULT_CONTEXT_LIMIT;
            const percent = Math.round((this.lastTokenCount / contextLimit) * 100);
            return { used: this.lastTokenCount, limit: contextLimit, percent };
        }
        // Fallback to heuristic
        let charCount = 0;
        for (const msg of this.conversation) {
            charCount += msg.content.length;
            if (msg.toolCalls)
                charCount += JSON.stringify(msg.toolCalls).length;
        }
        const model = getModelById(this.currentModelId);
        const contextLimit = model?.contextWindow ?? DEFAULT_CONTEXT_LIMIT;
        const usedTokens = Math.round(charCount / CHARS_PER_TOKEN);
        const percent = Math.round((usedTokens / contextLimit) * 100);
        return { used: usedTokens, limit: contextLimit, percent };
    }
    getConversation() {
        return this.conversation;
    }
    setConversation(conversation) {
        this.conversation = conversation;
    }
    clearConversation() {
        const system = this.conversation.find((m) => m.role === "system");
        this.conversation = system ? [system] : [];
        this.lastTokenCount = undefined;
    }
    getSystemPrompt() {
        const system = this.conversation.find((m) => m.role === "system");
        return system?.content ?? "";
    }
    setSystemPrompt(prompt) {
        const systemIdx = this.conversation.findIndex((m) => m.role === "system");
        if (systemIdx >= 0) {
            this.conversation[systemIdx] = { role: "system", content: prompt };
        }
        else {
            this.conversation.unshift({ role: "system", content: prompt });
        }
    }
    getModelId() {
        return this.currentModelId;
    }
    setProvider(name) {
        this.providerScope = name;
        const model = defaultModelForProvider(name);
        this.setModel(model.id);
    }
    setModel(modelIdOrShort) {
        const resolved = resolveModelId(modelIdOrShort, this.providerScope);
        if (!resolved)
            throw new Error(`Unknown model: ${modelIdOrShort}`);
        const model = getModelById(resolved);
        if (!model)
            throw new Error(`Unknown model: ${modelIdOrShort}`);
        this.currentModelId = model.id;
        this.llm = createLLMClient(this.currentModelId);
    }
    async compact() {
        const beforeUsage = this.getContextUsage();
        this.conversation.push({
            role: "user",
            content: "Summarize our conversation so far in a concise paragraph. Focus on key decisions, code changes, and current state. This will replace the conversation history.",
        });
        let summary = "";
        for await (const event of this.llm.chat({
            messages: this.conversation,
            tools: this.tools,
        })) {
            if (event.type === "text_delta")
                summary += event.text;
        }
        const system = this.conversation.find((m) => m.role === "system");
        this.conversation = [
            ...(system ? [system] : []),
            { role: "user", content: `[Conversation Summary]\n${summary}` },
            { role: "assistant", content: "Got it. I have the context from our previous conversation." },
        ];
        const afterUsage = this.getContextUsage();
        this.tracer?.contextCompact(beforeUsage.used, afterUsage.used);
        return summary;
    }
    /**
     * Smart compaction that preserves important context without LLM call.
     * Faster than compact() but may lose some nuance.
     */
    smartCompact(options) {
        const beforeUsage = this.getContextUsage();
        const systemMsg = this.conversation.find((m) => m.role === "system");
        const systemPrompt = systemMsg?.content ?? "";
        const compacted = smartCompact(this.conversation, options);
        this.conversation = rebuildFromCompacted(systemPrompt, compacted);
        const afterUsage = this.getContextUsage();
        this.tracer?.contextCompact(beforeUsage.used, afterUsage.used);
    }
    /**
     * Validate tool arguments against schema.
     * Returns error message if invalid, undefined if valid.
     */
    validateToolArgs(tool, args) {
        const schema = tool.inputSchema;
        if (!schema.required)
            return undefined;
        for (const field of schema.required) {
            if (args[field] === undefined || args[field] === null) {
                return `Missing required field: ${field}`;
            }
        }
        return undefined;
    }
    /**
     * Truncate tool output to prevent context blowup.
     */
    truncateResult(result) {
        if (result.ok) {
            const { text, truncated, originalLength } = truncateToolOutput(result.output, DEFAULT_TOOL_OUTPUT_MAX);
            return {
                ...result,
                output: text,
                data: {
                    ...result.data,
                    ...(truncated ? { truncated: true, originalLength } : {}),
                },
            };
        }
        // Also truncate error messages
        const { text, truncated } = truncateToolOutput(result.error, DEFAULT_TOOL_OUTPUT_MAX);
        return { ...result, error: text };
    }
    /**
     * Legacy chat method for backward compatibility.
     * Wraps chatWithConstraints with no constraints.
     */
    async chat(userMessage, callbacks, abortSignal) {
        const result = await this.chatWithConstraints(userMessage, callbacks, abortSignal);
        return result.response;
    }
    /**
     * Chat with explicit constraints and structured result.
     */
    async chatWithConstraints(userMessage, callbacks, abortSignal, constraints, subagentCtx) {
        const startTime = Date.now();
        let totalToolCalls = 0;
        let iterations = 0;
        let stoppedReason = "complete";
        let lastText = "";
        // Set up parallel execution semaphore
        const maxParallel = constraints?.maxParallelTools ?? DEFAULT_MAX_PARALLEL_TOOLS;
        const toolSemaphore = new Semaphore(maxParallel);
        // Track turn index for tracing
        const turnIndex = this.conversation.filter((m) => m.role === "user").length;
        this.tracer?.turnStart(userMessage, turnIndex);
        this.conversation.push({ role: "user", content: userMessage });
        Logger.debug("User message", userMessage);
        // Set up timeout if specified
        let timeoutId;
        let timedOut = false;
        if (constraints?.timeoutMs) {
            timeoutId = setTimeout(() => {
                timedOut = true;
            }, constraints.timeoutMs);
        }
        try {
            while (true) {
                // Check constraints before each iteration
                if (timedOut) {
                    stoppedReason = "timeout";
                    break;
                }
                if (abortSignal?.aborted) {
                    stoppedReason = "aborted";
                    break;
                }
                if (constraints?.maxIterations && iterations >= constraints.maxIterations) {
                    stoppedReason = "max_iterations";
                    break;
                }
                if (constraints?.maxToolCalls && totalToolCalls >= constraints.maxToolCalls) {
                    stoppedReason = "max_tool_calls";
                    break;
                }
                const contextUsage = this.getContextUsage();
                if (constraints?.maxContextPercent && contextUsage.percent >= constraints.maxContextPercent) {
                    stoppedReason = "context_limit";
                    break;
                }
                iterations++;
                Logger.llm("Starting generation");
                this.tracer?.llmStart(this.currentModelId, iterations);
                const llmStartTime = Date.now();
                let text = "";
                const toolCalls = [];
                try {
                    for await (const event of this.llm.chat({
                        messages: this.conversation,
                        tools: this.tools,
                        abortSignal,
                    })) {
                        if (timedOut || abortSignal?.aborted) {
                            if (text)
                                this.conversation.push({ role: "assistant", content: text });
                            stoppedReason = timedOut ? "timeout" : "aborted";
                            throw new AbortError(text);
                        }
                        if (event.type === "text_delta" && event.text) {
                            callbacks?.onChunk?.(event.text);
                            text += event.text;
                        }
                        if (event.type === "thinking_delta" && event.text) {
                            callbacks?.onThinking?.(event.text);
                        }
                        if (event.type === "tool_call") {
                            if (toolCalls.length === 0 && text) {
                                callbacks?.onTextComplete?.();
                            }
                            toolCalls.push(event.toolCall);
                        }
                        if (event.type === "tool_call_delta") {
                            if (text && toolCalls.length === 0) {
                                callbacks?.onTextComplete?.();
                            }
                            callbacks?.onToolCallDelta?.({
                                index: event.index,
                                id: event.id,
                                name: event.name,
                                argsText: event.argsText,
                            });
                        }
                        // Capture token usage if provided
                        if (event.type === "usage" && event.totalTokens) {
                            this.lastTokenCount = event.totalTokens;
                        }
                        if (event.type === "error") {
                            throw event.error;
                        }
                    }
                }
                catch (error) {
                    if (error instanceof AbortError) {
                        lastText = error.partialText;
                        throw error;
                    }
                    if (error instanceof Error && error.name === "AbortError") {
                        if (text)
                            this.conversation.push({ role: "assistant", content: text });
                        stoppedReason = "aborted";
                        lastText = text;
                        throw new AbortError(text);
                    }
                    Logger.debug("LLM error", error);
                    this.tracer?.error(String(error));
                    stoppedReason = "error";
                    throw error;
                }
                this.tracer?.llmEnd(Date.now() - llmStartTime, toolCalls.length > 0, this.lastTokenCount);
                if (toolCalls.length > 0) {
                    this.conversation.push({ role: "assistant", content: text, toolCalls });
                    // Build execution context once (shared across parallel executions)
                    const effectiveCwd = this.workspace ?? process.cwd();
                    const systemPrompt = this.conversation.find((m) => m.role === "system")?.content ?? "";
                    // Execute a single tool call with semaphore for concurrency control
                    const executeOne = async (call) => {
                        const tool = this.toolMap.get(call.name);
                        const toolStartTime = Date.now();
                        // Acquire semaphore slot (waits if at limit)
                        const release = await toolSemaphore.acquire();
                        try {
                            this.tracer?.toolStart(call.name, call.args, call.id);
                            // Unknown tool
                            if (!tool) {
                                const errorResult = {
                                    ok: false,
                                    error: `Unknown tool: ${call.name}`,
                                    code: "invalid_args",
                                    canRetry: true,
                                };
                                return { call, result: errorResult, durationMs: Date.now() - toolStartTime, truncated: false };
                            }
                            // Validate arguments
                            const validationError = this.validateToolArgs(tool, call.args);
                            if (validationError) {
                                const errorResult = {
                                    ok: false,
                                    error: validationError,
                                    code: "invalid_args",
                                    canRetry: true,
                                };
                                return { call, result: errorResult, durationMs: Date.now() - toolStartTime, truncated: false };
                            }
                            Logger.tool(call.name, call.args, "executing...");
                            callbacks?.onToolStart?.(call.name, call.args);
                            // Build tool context with subagent hierarchy info
                            const ctx = {
                                abortSignal,
                                cwd: effectiveCwd,
                                workspace: this.workspace,
                                model: this.currentModelId,
                                systemPrompt,
                                subagentPrompt: this.subagentPrompt,
                                tools: this.tools,
                                // Subagent hierarchy (passed down from parent or defaults)
                                subagentDepth: subagentCtx?.subagentDepth ?? 0,
                                maxSubagentDepth: subagentCtx?.maxSubagentDepth ?? 2,
                                subagentConstraints: subagentCtx?.subagentConstraints,
                                runtime: subagentCtx?.runtime,
                                // Streaming callbacks
                                onText: callbacks?.onChunk,
                                onThinking: callbacks?.onThinking,
                                onToolCall: callbacks?.onToolCall
                                    ? (name, args, result) => {
                                        callbacks.onToolCall?.(name, args, result);
                                    }
                                    : undefined,
                                onToolCallDelta: callbacks?.onToolCallDelta,
                                onSubagentStart: callbacks?.onSubagentStart,
                                onSubagentEnd: callbacks?.onSubagentEnd,
                                onSubagentToolStart: callbacks?.onSubagentToolStart,
                                onSubagentToolEnd: callbacks?.onSubagentToolEnd,
                                onToolOutput: callbacks?.onToolOutput,
                                onSubagentChunk: subagentCtx?.onSubagentChunk ?? callbacks?.onSubagentChunk,
                                onSubagentThinking: subagentCtx?.onSubagentThinking ?? callbacks?.onSubagentThinking,
                            };
                            let response = await tool.execute(call.args, ctx);
                            // Truncate output to prevent context blowup
                            response = this.truncateResult(response);
                            const truncated = response.ok && response.data?.truncated === true;
                            const diff = response.ok && response.diff ? response.diff : undefined;
                            Logger.tool(call.name, call.args, response);
                            return { call, result: response, diff, durationMs: Date.now() - toolStartTime, truncated };
                        }
                        catch (error) {
                            Logger.debug("Tool execution error", { tool: call.name, error: String(error) });
                            const errorResult = {
                                ok: false,
                                error: String(error),
                                code: "unknown",
                                canRetry: false,
                            };
                            return { call, result: errorResult, durationMs: Date.now() - toolStartTime, truncated: false };
                        }
                        finally {
                            release();
                        }
                    };
                    // Check how many we can execute before hitting limit
                    const maxToExecute = constraints?.maxToolCalls
                        ? Math.max(0, constraints.maxToolCalls - totalToolCalls)
                        : toolCalls.length;
                    const callsToExecute = toolCalls.slice(0, maxToExecute);
                    if (callsToExecute.length < toolCalls.length) {
                        stoppedReason = "max_tool_calls";
                    }
                    // Execute tools in parallel with semaphore limiting concurrency
                    const promises = callsToExecute.map((call) => executeOne(call));
                    const results = await Promise.allSettled(promises);
                    // Process results IN ORDER (stable conversation ordering)
                    for (let i = 0; i < callsToExecute.length; i++) {
                        const call = callsToExecute[i];
                        const settled = results[i];
                        let execResult;
                        if (settled.status === "fulfilled") {
                            execResult = settled.value;
                        }
                        else {
                            // Promise rejected (shouldn't happen with our try/catch, but handle it)
                            execResult = {
                                call,
                                result: { ok: false, error: String(settled.reason), code: "unknown", canRetry: false },
                                durationMs: 0,
                                truncated: false,
                            };
                        }
                        totalToolCalls++;
                        // Fire callbacks
                        callbacks?.onToolCall?.(call.name, call.args, execResult.result, execResult.diff);
                        // Add to conversation
                        this.conversation.push({
                            role: "tool",
                            toolCallId: call.id,
                            content: JSON.stringify(execResult.result),
                            providerMeta: { toolName: call.name, thoughtSignature: call.thoughtSignature },
                        });
                        // Trace
                        this.tracer?.toolEnd(call.name, call.id, execResult.result.ok, execResult.durationMs, execResult.result.ok ? execResult.result.output.length : execResult.result.error.length, execResult.truncated);
                    }
                    // Check if we need to stop due to constraints
                    if (stoppedReason !== "complete") {
                        break;
                    }
                    continue;
                }
                if (text) {
                    this.conversation.push({ role: "assistant", content: text });
                    Logger.debug("Assistant response length", text.length);
                    lastText = text;
                    break;
                }
                lastText = "";
                break;
            }
        }
        finally {
            if (timeoutId)
                clearTimeout(timeoutId);
        }
        const durationMs = Date.now() - startTime;
        const contextUsage = this.getContextUsage();
        this.tracer?.turnEnd(stoppedReason, iterations, totalToolCalls, durationMs);
        return {
            response: lastText,
            stoppedReason,
            metrics: {
                toolCalls: totalToolCalls,
                iterations,
                durationMs,
                contextPercent: contextUsage.percent,
                tokensUsed: this.lastTokenCount,
            },
        };
    }
    restoreConversation(messages) {
        this.conversation = messages;
    }
}
