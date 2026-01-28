import { Agent } from "../agent";
let subagentCounter = 0;
/** Default constraints for subagents (same as parent - no limits) */
const DEFAULT_SUBAGENT_CONSTRAINTS = {
    maxIterations: Infinity,
    maxToolCalls: Infinity,
    timeoutMs: Infinity,
    maxContextPercent: 100,
};
export const subagentTool = {
    name: "subagent",
    description: "Spawn a child agent to complete a subtask. The subagent runs to completion and returns a summary. Use for complex subtasks that benefit from isolated reasoning. Multiple subagents can run in parallel if spawned in the same turn.",
    inputSchema: {
        type: "object",
        properties: {
            prompt: {
                type: "string",
                description: "The task and context for the subagent to complete",
            },
            description: {
                type: "string",
                description: "Short label for display (e.g., 'refactor auth module')",
            },
            returnGuidance: {
                type: "string",
                description: "What the subagent should return when done (e.g., 'list of files changed', 'summary of findings', 'the implementation code')",
            },
        },
        required: ["prompt", "description"],
    },
    // Subagents are safe to run in parallel (each has isolated context)
    concurrency: "parallel",
    async execute(input, ctx) {
        const { prompt, description, returnGuidance } = input;
        if (!ctx.model || !ctx.systemPrompt || !ctx.tools) {
            return {
                ok: false,
                error: "Subagent context not available (missing model, systemPrompt, or tools)",
                code: "invalid_args",
                canRetry: false,
            };
        }
        // Check depth limit
        const depth = ctx.subagentDepth ?? 0;
        const maxDepth = ctx.maxSubagentDepth ?? 2;
        if (depth >= maxDepth) {
            return {
                ok: false,
                error: `Maximum subagent depth reached (${maxDepth}). Cannot spawn nested subagent.`,
                code: "permission",
                canRetry: false,
            };
        }
        const id = `subagent-${++subagentCounter}`;
        const startTime = Date.now();
        let toolCount = 0;
        ctx.onSubagentStart?.(id, description);
        // Allow subagent tool at deeper levels until maxDepth
        const childTools = depth + 1 >= maxDepth
            ? ctx.tools.filter((t) => t.name !== "subagent")
            : ctx.tools;
        const agentPrompt = ctx.subagentPrompt ?? ctx.systemPrompt;
        const agent = new Agent(childTools, agentPrompt, {
            modelId: ctx.model,
            workspace: ctx.workspace,
        });
        // Create child abort controller that responds to parent abort
        const childController = new AbortController();
        const onParentAbort = () => childController.abort();
        ctx.abortSignal?.addEventListener("abort", onParentAbort);
        // Build callbacks with namespaced streaming
        const callbacks = {
            onChunk: (text) => {
                ctx.onSubagentChunk?.(id, text);
            },
            onThinking: (text) => {
                ctx.onSubagentThinking?.(id, text);
            },
            onToolStart: (name, args) => {
                ctx.onSubagentToolStart?.(id, name, args);
            },
            onToolCall: (name, args, result) => {
                toolCount++;
                const normalizedResult = {
                    ok: result.ok,
                    output: result.ok ? result.output : undefined,
                    error: result.ok ? undefined : result.error,
                };
                ctx.onSubagentToolEnd?.(id, name, args, normalizedResult);
            },
            // Forward subagent callbacks for nested subagents
            onSubagentStart: ctx.onSubagentStart,
            onSubagentEnd: ctx.onSubagentEnd,
            onSubagentToolStart: ctx.onSubagentToolStart,
            onSubagentToolEnd: ctx.onSubagentToolEnd,
        };
        // Merge constraints: use provided or defaults
        const constraints = {
            ...DEFAULT_SUBAGENT_CONSTRAINTS,
            ...ctx.subagentConstraints,
        };
        // Build the full prompt with return guidance if provided
        const fullPrompt = returnGuidance
            ? `${prompt}\n\n---\nWhen you have completed this task, respond with: ${returnGuidance}`
            : prompt;
        try {
            const result = await agent.chatWithConstraints(fullPrompt, callbacks, childController.signal, constraints, {
                // Pass down subagent context
                subagentDepth: depth + 1,
                maxSubagentDepth: maxDepth,
                subagentConstraints: constraints,
                runtime: ctx.runtime,
                // Forward streaming callbacks
                onSubagentChunk: ctx.onSubagentChunk,
                onSubagentThinking: ctx.onSubagentThinking,
            });
            const durationMs = Date.now() - startTime;
            ctx.onSubagentEnd?.(id, {
                ok: true,
                summary: result.response.slice(0, 200),
                toolCount,
                durationMs,
            });
            // Return structured result
            return {
                ok: true,
                output: `[Subagent: ${description}]\n\n${result.response}`,
                data: {
                    subagentId: id,
                    description,
                    depth: depth + 1,
                    stoppedReason: result.stoppedReason,
                    metrics: result.metrics,
                },
            };
        }
        catch (error) {
            const durationMs = Date.now() - startTime;
            const errorStr = String(error);
            // Determine error code
            let code = "unknown";
            let canRetry = false;
            if (errorStr.includes("aborted") || errorStr.includes("Abort")) {
                code = "timeout";
                canRetry = true;
            }
            else if (errorStr.includes("timeout") || errorStr.includes("Timeout")) {
                code = "timeout";
                canRetry = true;
            }
            ctx.onSubagentEnd?.(id, {
                ok: false,
                summary: errorStr.slice(0, 200),
                toolCount,
                durationMs,
            });
            return {
                ok: false,
                error: `Subagent failed: ${errorStr}`,
                code,
                canRetry,
            };
        }
        finally {
            ctx.abortSignal?.removeEventListener("abort", onParentAbort);
        }
    },
};
