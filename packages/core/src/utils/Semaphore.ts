/**
 * Simple semaphore for limiting concurrent operations.
 * Used to control parallel tool execution and LLM API calls.
 */
export class Semaphore {
  private queue: Array<() => void> = [];
  private active = 0;

  constructor(private readonly limit: number) {}

  /**
   * Acquire a slot. Returns a release function.
   * If limit reached, waits until a slot is available.
   */
  async acquire(): Promise<() => void> {
    if (this.active < this.limit) {
      this.active++;
      return () => this.release();
    }
    return new Promise<() => void>((resolve) => {
      this.queue.push(() => {
        this.active++;
        resolve(() => this.release());
      });
    });
  }

  private release(): void {
    this.active--;
    const next = this.queue.shift();
    if (next) next();
  }

  /**
   * Get current active count.
   */
  getActive(): number {
    return this.active;
  }

  /**
   * Get number of waiters in queue.
   */
  getWaiting(): number {
    return this.queue.length;
  }
}

/**
 * Global runtime for shared resource limits across all agents/subagents.
 */
export class AgentRuntime {
  /** Limits concurrent LLM API calls (prevents rate limiting) */
  readonly llmSemaphore: Semaphore;
  /** Limits concurrent tool executions */
  readonly toolSemaphore: Semaphore;

  private static instance: AgentRuntime | null = null;

  constructor(options?: { maxLLMConcurrency?: number; maxToolConcurrency?: number }) {
    this.llmSemaphore = new Semaphore(options?.maxLLMConcurrency ?? 3);
    this.toolSemaphore = new Semaphore(options?.maxToolConcurrency ?? 6);
  }

  /**
   * Get or create the singleton runtime instance.
   */
  static getInstance(options?: { maxLLMConcurrency?: number; maxToolConcurrency?: number }): AgentRuntime {
    if (!AgentRuntime.instance) {
      AgentRuntime.instance = new AgentRuntime(options);
    }
    return AgentRuntime.instance;
  }

  /**
   * Reset the singleton (for testing).
   */
  static reset(): void {
    AgentRuntime.instance = null;
  }
}
