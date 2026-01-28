/**
 * Simple semaphore for limiting concurrent operations.
 * Used to control parallel tool execution and LLM API calls.
 */
export class Semaphore {
    limit;
    queue = [];
    active = 0;
    constructor(limit) {
        this.limit = limit;
    }
    /**
     * Acquire a slot. Returns a release function.
     * If limit reached, waits until a slot is available.
     */
    async acquire() {
        if (this.active < this.limit) {
            this.active++;
            return () => this.release();
        }
        return new Promise((resolve) => {
            this.queue.push(() => {
                this.active++;
                resolve(() => this.release());
            });
        });
    }
    release() {
        this.active--;
        const next = this.queue.shift();
        if (next)
            next();
    }
    /**
     * Get current active count.
     */
    getActive() {
        return this.active;
    }
    /**
     * Get number of waiters in queue.
     */
    getWaiting() {
        return this.queue.length;
    }
}
/**
 * Global runtime for shared resource limits across all agents/subagents.
 */
export class AgentRuntime {
    /** Limits concurrent LLM API calls (prevents rate limiting) */
    llmSemaphore;
    /** Limits concurrent tool executions */
    toolSemaphore;
    static instance = null;
    constructor(options) {
        this.llmSemaphore = new Semaphore(options?.maxLLMConcurrency ?? 3);
        this.toolSemaphore = new Semaphore(options?.maxToolConcurrency ?? 6);
    }
    /**
     * Get or create the singleton runtime instance.
     */
    static getInstance(options) {
        if (!AgentRuntime.instance) {
            AgentRuntime.instance = new AgentRuntime(options);
        }
        return AgentRuntime.instance;
    }
    /**
     * Reset the singleton (for testing).
     */
    static reset() {
        AgentRuntime.instance = null;
    }
}
