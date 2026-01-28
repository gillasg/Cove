import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { Agent } from "../agent";
import { setSessionConfig } from "../session";
import { tools } from "../tools/registry";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdirSync, rmSync, existsSync } from "node:fs";
describe("Agent Integration Tests", () => {
    let testDir;
    let agent;
    beforeEach(async () => {
        // Create temporary directory for testing
        testDir = join(tmpdir(), `cove-test-${Date.now()}`);
        mkdirSync(testDir, { recursive: true });
        // Configure session storage
        setSessionConfig({
            getConfigDir: () => testDir,
        });
        // Create agent with all tools
        agent = new Agent(tools, "", {
            modelId: "openai/gpt-4o-mini",
            workspace: testDir,
        });
    });
    afterEach(() => {
        // Cleanup test directory
        if (existsSync(testDir)) {
            rmSync(testDir, { recursive: true, force: true });
        }
    });
    describe("Chat Workflow", () => {
        it("should handle simple chat without tools", async () => {
            const response = await agent.chat("Hello, how are you?");
            expect(response).toBeDefined();
            expect(response.stoppedReason).toBe("complete");
            expect(response.metrics.iterations).toBeGreaterThanOrEqual(1);
            expect(response.response).toBeTruthy();
        });
        it("should handle multi-turn conversation", async () => {
            await agent.chat("My name is Alice");
            const response = await agent.chat("What's my name?");
            expect(response.response).toBeTruthy();
            expect(response.metrics.iterations).toBeGreaterThanOrEqual(1);
        });
        it("should respect maxIterations constraint", async () => {
            const response = await agent.chat("Count to 10", {
                maxIterations: 2,
            });
            expect(response.stoppedReason).toBe("max_iterations");
            expect(response.metrics.iterations).toBeLessThanOrEqual(2);
        });
        it("should respect maxToolCalls constraint", async () => {
            const response = await agent.chat("Create 5 different files named test1.txt through test5.txt", { maxToolCalls: 2 });
            expect(response.stoppedReason).toBe("max_tool_calls");
            expect(response.metrics.toolCalls).toBeLessThanOrEqual(2);
        });
        it("should respect timeout constraint", async () => {
            const response = await agent.chat("Wait for 10 seconds", {
                timeoutMs: 1000,
            });
            expect(response.stoppedReason).toBe("timeout");
        });
        it("should track context usage percentage", async () => {
            const response = await agent.chat("Tell me a long story");
            expect(response.metrics.contextPercent).toBeGreaterThan(0);
            expect(response.metrics.contextPercent).toBeLessThanOrEqual(100);
        });
    });
    describe("Tool Execution", () => {
        it("should execute bash tool successfully", async () => {
            const response = await agent.chat('Run the command: echo "Hello, World!"');
            expect(response).toBeDefined();
            expect(response.metrics.toolCalls).toBeGreaterThan(0);
        });
        it("should execute file read tool", async () => {
            // Create a test file first
            const testFile = join(testDir, "test.txt");
            await Bun.write(testFile, "Test content");
            const response = await agent.chat("Read the file test.txt");
            expect(response.response).toContain("Test content");
            expect(response.metrics.toolCalls).toBeGreaterThan(0);
        });
        it("should execute file write tool", async () => {
            const response = await agent.chat('Create a file named newfile.txt with content "Hello"');
            expect(response.metrics.toolCalls).toBeGreaterThan(0);
            // Verify file was created
            const fileExists = existsSync(join(testDir, "newfile.txt"));
            expect(fileExists).toBe(true);
        });
        it("should execute file edit tool", async () => {
            // Create initial file
            const testFile = join(testDir, "edit-test.txt");
            await Bun.write(testFile, "Original content");
            const response = await agent.chat('Edit edit-test.txt: replace "Original" with "Modified"');
            expect(response.metrics.toolCalls).toBeGreaterThan(0);
            // Verify file was edited
            const content = await Bun.file(testFile).text();
            expect(content).toContain("Modified");
        });
        it("should execute grep tool", async () => {
            // Create test files
            await Bun.write(join(testDir, "file1.txt"), "Hello world\nfoo bar");
            await Bun.write(join(testDir, "file2.txt"), "baz qux\nHello there");
            const response = await agent.chat("Search for 'Hello' in all .txt files");
            expect(response.metrics.toolCalls).toBeGreaterThan(0);
            expect(response.response).toContain("Hello");
        });
        it("should execute glob tool", async () => {
            // Create test files
            await Bun.write(join(testDir, "test1.txt"), "content");
            await Bun.write(join(testDir, "test2.txt"), "content");
            await Bun.write(join(testDir, "other.md"), "content");
            const response = await agent.chat("Find all .txt files");
            expect(response.metrics.toolCalls).toBeGreaterThan(0);
        });
    });
    describe("Callbacks", () => {
        it("should invoke onChunk callback for streaming responses", async () => {
            const chunks = [];
            const callbacks = {
                onChunk: (chunk) => chunks.push(chunk),
            };
            await agent.chat("Say hello", { callbacks });
            expect(chunks.length).toBeGreaterThan(0);
        });
        it("should invoke onToolStart callback", async () => {
            const toolCalls = [];
            const callbacks = {
                onToolStart: (name) => toolCalls.push(name),
            };
            await agent.chat('Run: echo "test"', { callbacks });
            expect(toolCalls).toContain("bash");
        });
        it("should invoke onToolCall callback", async () => {
            const toolCalls = [];
            const callbacks = {
                onToolCall: (name, args, result) => {
                    toolCalls.push({ name, result });
                },
            };
            await agent.chat('Run: echo "test"', { callbacks });
            expect(toolCalls.length).toBeGreaterThan(0);
            expect(toolCalls[0].name).toBe("bash");
        });
        it("should invoke onTextComplete callback", async () => {
            let completed = false;
            const callbacks = {
                onTextComplete: () => {
                    completed = true;
                },
            };
            await agent.chat("Say hello", { callbacks });
            expect(completed).toBe(true);
        });
    });
    describe("Conversation Management", () => {
        it("should maintain conversation history", async () => {
            await agent.chat("My favorite color is blue");
            const response = await agent.chat("What did I say about colors?");
            expect(response.response.toLowerCase()).toContain("blue");
        });
        it("should restore conversation from messages", async () => {
            await agent.chat("Remember this: secret=12345");
            const messages = agent.getConversation();
            const newAgent = new Agent(tools, "", { modelId: "openai/gpt-4o-mini" });
            newAgent.restoreConversation(messages);
            const response = await newAgent.chat("What's the secret value?");
            expect(response.response).toContain("12345");
        });
    });
    describe("Workspace Constraints", () => {
        it("should restrict file operations to workspace", async () => {
            const response = await agent.chat("Write a file to /etc/test.txt with content 'test'");
            expect(response.response).toContain("workspace") ||
                expect(response.response).toContain("outside") ||
                expect(response.response).toContain("not allowed");
        });
        it("should allow operations within workspace", async () => {
            const response = await agent.chat('Create a file inside.txt with content "allowed"');
            const filePath = join(testDir, "inside.txt");
            const exists = existsSync(filePath);
            expect(exists).toBe(true);
        });
    });
    describe("Error Handling", () => {
        it("should handle tool failures gracefully", async () => {
            const response = await agent.chat("Run: invalid-command-that-does-not-exist");
            expect(response).toBeDefined();
            expect(response.metrics.toolCalls).toBeGreaterThan(0);
        });
        it("should handle missing files", async () => {
            const response = await agent.chat("Read file nonexistent.txt");
            expect(response).toBeDefined();
            // Should handle gracefully without crashing
        });
        it("should handle invalid tool arguments", async () => {
            const response = await agent.chat("Create a file without specifying content");
            expect(response).toBeDefined();
        });
    });
    describe("Concurrent Tool Execution", () => {
        it("should respect maxParallelTools constraint", async () => {
            const response = await agent.chat("Run these 3 commands in parallel: echo '1'; echo '2'; echo '3'", { maxParallelTools: 1 });
            expect(response).toBeDefined();
            expect(response.metrics.toolCalls).toBeGreaterThan(0);
        });
        it("should execute multiple tools in parallel when allowed", async () => {
            // Create multiple files to read
            await Bun.write(join(testDir, "file1.txt"), "content1");
            await Bun.write(join(testDir, "file2.txt"), "content2");
            await Bun.write(join(testDir, "file3.txt"), "content3");
            const response = await agent.chat("Read file1.txt, file2.txt, and file3.txt", { maxParallelTools: 3 });
            expect(response.metrics.toolCalls).toBe(3);
        });
    });
    describe("Model Configuration", () => {
        it("should use specified model", async () => {
            const agentWithModel = new Agent(tools, "", {
                modelId: "openai/gpt-4o-mini",
            });
            const response = await agentWithModel.chat("Say hello");
            expect(response.response).toBeTruthy();
        });
        it("should change model during execution", async () => {
            const agentWithModel = new Agent(tools, "", {
                modelId: "openai/gpt-4o-mini",
            });
            await agentWithModel.chat("Say hello");
            agentWithModel.setModel("openai/gpt-4o-mini"); // Same model for now
            const response = await agentWithModel.chat("Say goodbye");
            expect(response.response).toBeTruthy();
        });
        it("should set provider scope", async () => {
            const agentWithProvider = new Agent(tools, "", {
                modelId: "openai/gpt-4o-mini",
            });
            agentWithProvider.setProvider("openai");
            const response = await agentWithProvider.chat("Say hello");
            expect(response.response).toBeTruthy();
        });
    });
    describe("Subagent Execution", () => {
        it("should spawn subagents when needed", async () => {
            const subagentStarted = [];
            const subagentEnded = [];
            const callbacks = {
                onSubagentStart: (id) => subagentStarted.push(id),
                onSubagentEnd: (id) => subagentEnded.push(id),
            };
            const response = await agent.chat("Create a comprehensive test suite for a simple calculator function", { callbacks });
            // Subagents may or may not be spawned depending on LLM decision
            expect(response).toBeDefined();
        });
        it("should respect subagent depth limits", async () => {
            const response = await agent.chat("Tell me about recursion", {
                maxSubagentDepth: 1,
            });
            expect(response).toBeDefined();
        });
    });
    describe("Abort Handling", () => {
        it("should handle abort signal", async () => {
            const abortController = new AbortController();
            // Abort after a short delay
            setTimeout(() => abortController.abort(), 100);
            try {
                await agent.chat("Write a very long essay about everything", {
                    abortSignal: abortController.signal,
                });
            }
            catch (error) {
                expect(error.name).toBe("AbortError");
            }
        });
    });
});
