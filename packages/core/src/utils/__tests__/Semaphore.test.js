import { describe, it, expect, beforeEach } from "bun:test";
import { Semaphore, AgentRuntime } from "../Semaphore";
describe("Semaphore", () => {
    describe("constructor", () => {
        it("should create a semaphore with specified limit", () => {
            const semaphore = new Semaphore(5);
            expect(semaphore.getActive()).toBe(0);
            expect(semaphore.getWaiting()).toBe(0);
        });
        it("should create a semaphore with limit of 1", () => {
            const semaphore = new Semaphore(1);
            expect(semaphore.getActive()).toBe(0);
        });
        it("should create a semaphore with limit of 0", () => {
            const semaphore = new Semaphore(0);
            expect(semaphore.getActive()).toBe(0);
        });
    });
    describe("acquire", () => {
        it("should immediately acquire when under limit", async () => {
            const semaphore = new Semaphore(2);
            const release = await semaphore.acquire();
            expect(semaphore.getActive()).toBe(1);
            expect(semaphore.getWaiting()).toBe(0);
            release();
            expect(semaphore.getActive()).toBe(0);
        });
        it("should allow multiple acquisitions up to limit", async () => {
            const semaphore = new Semaphore(3);
            const release1 = await semaphore.acquire();
            const release2 = await semaphore.acquire();
            const release3 = await semaphore.acquire();
            expect(semaphore.getActive()).toBe(3);
            release1();
            release2();
            release3();
            expect(semaphore.getActive()).toBe(0);
        });
        it("should queue acquisition when limit reached", async () => {
            const semaphore = new Semaphore(1);
            const release1 = await semaphore.acquire();
            expect(semaphore.getActive()).toBe(1);
            // This should queue
            let release2Acquired = false;
            const acquire2 = semaphore.acquire().then((release) => {
                release2Acquired = true;
                return release;
            });
            // Give time to queue
            await new Promise((resolve) => setTimeout(resolve, 10));
            expect(semaphore.getWaiting()).toBe(1);
            expect(release2Acquired).toBe(false);
            // Release first, allowing second to acquire
            release1();
            const release2 = await acquire2;
            expect(semaphore.getActive()).toBe(1);
            expect(semaphore.getWaiting()).toBe(0);
            expect(release2Acquired).toBe(true);
            release2();
        });
        it("should process queue in FIFO order", async () => {
            const semaphore = new Semaphore(1);
            const release1 = await semaphore.acquire();
            const order = [];
            const p1 = semaphore.acquire().then((release) => {
                order.push(1);
                return release;
            });
            const p2 = semaphore.acquire().then((release) => {
                order.push(2);
                return release;
            });
            const p3 = semaphore.acquire().then((release) => {
                order.push(3);
                return release;
            });
            expect(semaphore.getWaiting()).toBe(3);
            release1();
            const r1 = await p1;
            expect(order).toEqual([1]);
            r1();
            const r2 = await p2;
            expect(order).toEqual([1, 2]);
            r2();
            const r3 = await p3;
            expect(order).toEqual([1, 2, 3]);
            r3();
            expect(semaphore.getActive()).toBe(0);
        });
        it("should handle zero limit correctly", async () => {
            const semaphore = new Semaphore(0);
            let acquired = false;
            const acquire1 = semaphore.acquire().then((release) => {
                acquired = true;
                return release;
            });
            await new Promise((resolve) => setTimeout(resolve, 10));
            expect(acquired).toBe(false);
            expect(semaphore.getWaiting()).toBe(1);
        });
        it("should return a release function", async () => {
            const semaphore = new Semaphore(1);
            const release = await semaphore.acquire();
            expect(typeof release).toBe("function");
            expect(() => release()).not.toThrow();
        });
    });
    describe("getActive", () => {
        it("should return correct active count", async () => {
            const semaphore = new Semaphore(5);
            expect(semaphore.getActive()).toBe(0);
            const r1 = await semaphore.acquire();
            expect(semaphore.getActive()).toBe(1);
            const r2 = await semaphore.acquire();
            const r3 = await semaphore.acquire();
            expect(semaphore.getActive()).toBe(3);
            r1();
            expect(semaphore.getActive()).toBe(2);
            r2();
            r3();
            expect(semaphore.getActive()).toBe(0);
        });
    });
    describe("getWaiting", () => {
        it("should return correct waiting count", async () => {
            const semaphore = new Semaphore(1);
            expect(semaphore.getWaiting()).toBe(0);
            const r1 = await semaphore.acquire();
            semaphore.acquire(); // Queue
            semaphore.acquire(); // Queue
            semaphore.acquire(); // Queue
            expect(semaphore.getWaiting()).toBe(3);
            r1();
            await new Promise((resolve) => setTimeout(resolve, 10));
            expect(semaphore.getWaiting()).toBe(2);
        });
    });
});
describe("AgentRuntime", () => {
    beforeEach(() => {
        AgentRuntime.reset();
    });
    describe("constructor", () => {
        it("should create runtime with default limits", () => {
            const runtime = new AgentRuntime();
            expect(runtime.llmSemaphore).toBeDefined();
            expect(runtime.toolSemaphore).toBeDefined();
        });
        it("should create runtime with custom limits", () => {
            const runtime = new AgentRuntime({ maxLLMConcurrency: 5, maxToolConcurrency: 10 });
            expect(runtime.llmSemaphore).toBeDefined();
            expect(runtime.toolSemaphore).toBeDefined();
        });
    });
    describe("getInstance", () => {
        it("should return singleton instance", () => {
            const instance1 = AgentRuntime.getInstance();
            const instance2 = AgentRuntime.getInstance();
            expect(instance1).toBe(instance2);
        });
        it("should create new instance if none exists", () => {
            AgentRuntime.reset();
            const instance = AgentRuntime.getInstance();
            expect(instance).toBeInstanceOf(AgentRuntime);
        });
        it("should ignore options when instance already exists", () => {
            const instance1 = AgentRuntime.getInstance({ maxLLMConcurrency: 1 });
            const instance2 = AgentRuntime.getInstance({ maxLLMConcurrency: 10 });
            expect(instance1).toBe(instance2);
        });
    });
    describe("reset", () => {
        it("should reset the singleton instance", () => {
            const instance1 = AgentRuntime.getInstance();
            AgentRuntime.reset();
            const instance2 = AgentRuntime.getInstance();
            expect(instance1).not.toBe(instance2);
        });
        it("should allow new instance with different options after reset", () => {
            AgentRuntime.getInstance({ maxLLMConcurrency: 1 });
            AgentRuntime.reset();
            const newRuntime = AgentRuntime.getInstance({ maxLLMConcurrency: 5 });
            expect(newRuntime).toBeInstanceOf(AgentRuntime);
        });
    });
});
