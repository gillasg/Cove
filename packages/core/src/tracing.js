/**
 * Unified Tracing System for Cove
 * Emits structured events for debugging, benchmarks, and JSON mode.
 */
/**
 * Trace emitter that manages listeners and emits events.
 */
export class TraceEmitter {
    listeners = new Set();
    subscribe(listener) {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }
    emit(event) {
        for (const listener of this.listeners) {
            try {
                listener(event);
            }
            catch {
                // Don't let listener errors break the agent
            }
        }
    }
    turnStart(message, turnIndex) {
        this.emit({
            type: "turn_start",
            timestamp: new Date().toISOString(),
            message,
            turnIndex,
        });
    }
    llmStart(model, iterationIndex) {
        this.emit({
            type: "llm_start",
            timestamp: new Date().toISOString(),
            model,
            iterationIndex,
        });
    }
    llmEnd(durationMs, hasToolCalls, tokensUsed) {
        this.emit({
            type: "llm_end",
            timestamp: new Date().toISOString(),
            tokensUsed,
            durationMs,
            hasToolCalls,
        });
    }
    toolStart(name, args, callId) {
        this.emit({
            type: "tool_start",
            timestamp: new Date().toISOString(),
            name,
            args,
            callId,
        });
    }
    toolEnd(name, callId, ok, durationMs, outputLength, truncated) {
        this.emit({
            type: "tool_end",
            timestamp: new Date().toISOString(),
            name,
            callId,
            ok,
            durationMs,
            outputLength,
            truncated,
        });
    }
    turnEnd(stoppedReason, totalIterations, totalToolCalls, durationMs) {
        this.emit({
            type: "turn_end",
            timestamp: new Date().toISOString(),
            stoppedReason,
            totalIterations,
            totalToolCalls,
            durationMs,
        });
    }
    contextCompact(beforeTokens, afterTokens) {
        this.emit({
            type: "context_compact",
            timestamp: new Date().toISOString(),
            beforeTokens,
            afterTokens,
        });
    }
    error(message, code) {
        this.emit({
            type: "error",
            timestamp: new Date().toISOString(),
            message,
            code,
        });
    }
}
// Global tracer instance for convenience
export const globalTracer = new TraceEmitter();
