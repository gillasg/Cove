import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { saveSession, loadSession, listSessions, deleteSession, clearOldSessions, setSessionConfig, } from "../session";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdirSync, rmSync, existsSync } from "node:fs";
describe("Session Integration Tests", () => {
    let testDir;
    beforeEach(() => {
        // Create temporary directory for testing
        testDir = join(tmpdir(), `cove-session-test-${Date.now()}`);
        mkdirSync(testDir, { recursive: true });
        // Configure session storage
        setSessionConfig({
            getConfigDir: () => testDir,
        });
    });
    afterEach(() => {
        // Cleanup test directory
        if (existsSync(testDir)) {
            rmSync(testDir, { recursive: true, force: true });
        }
    });
    describe("saveSession", () => {
        it("should save a new session", () => {
            const conversation = [
                { role: "user", content: "Hello" },
                { role: "assistant", content: "Hi there!" },
            ];
            const session = saveSession(conversation, {
                title: "Test Session",
                variant: "default",
                modelId: "openai/gpt-4o-mini",
            });
            expect(session.id).toBeDefined();
            expect(session.title).toBe("Test Session");
            expect(session.variant).toBe("default");
            expect(session.modelId).toBe("openai/gpt-4o-mini");
            expect(session.conversation).toEqual(conversation);
            expect(session.createdAt).toBeDefined();
            expect(session.updatedAt).toBeDefined();
            // Verify file exists
            const filePath = join(testDir, "sessions", `${session.id}.json`);
            expect(existsSync(filePath)).toBe(true);
        });
        it("should generate unique session IDs", () => {
            const conversation = [{ role: "user", content: "Test" }];
            const session1 = saveSession(conversation);
            const session2 = saveSession(conversation);
            expect(session1.id).not.toBe(session2.id);
        });
        it("should extract title from first user message", () => {
            const conversation = [
                { role: "user", content: "Create a web scraper for news sites" },
                { role: "assistant", content: "I'll help you create a web scraper" },
            ];
            const session = saveSession(conversation);
            expect(session.title).toBe("Create a web scraper for news sites");
        });
        it("should use 'Untitled Session' if no user message", () => {
            const conversation = [
                { role: "assistant", content: "Hello!" },
            ];
            const session = saveSession(conversation);
            expect(session.title).toBe("Untitled Session");
        });
        it("should truncate long titles", () => {
            const longContent = "A".repeat(100);
            const conversation = [{ role: "user", content: longContent }];
            const session = saveSession(conversation);
            expect(session.title.length).toBeLessThanOrEqual(53); // 50 chars + "..."
            expect(session.title).toContain("...");
        });
        it("should update existing session when ID provided", async () => {
            const conversation1 = [
                { role: "user", content: "First message" },
            ];
            const session1 = saveSession(conversation1, { id: "custom-id" });
            // Wait a bit to ensure updatedAt changes
            await new Promise((resolve) => setTimeout(resolve, 10));
            const conversation2 = [
                { role: "user", content: "First message" },
                { role: "assistant", content: "Response" },
                { role: "user", content: "Second message" },
            ];
            const session2 = saveSession(conversation2, { id: "custom-id" });
            expect(session2.id).toBe("custom-id");
            expect(session2.createdAt).toBe(session1.createdAt);
            expect(session2.updatedAt).not.toBe(session1.createdAt);
            expect(session2.conversation.length).toBe(3);
        });
        it("should use default variant when not specified", () => {
            const conversation = [{ role: "user", content: "Test" }];
            const session = saveSession(conversation);
            expect(session.variant).toBe("default");
        });
        it("should use default model when not specified", () => {
            const conversation = [{ role: "user", content: "Test" }];
            const session = saveSession(conversation);
            expect(session.modelId).toBe("glm/glm-4.7");
        });
    });
    describe("loadSession", () => {
        it("should load an existing session", () => {
            const conversation = [
                { role: "user", content: "Hello" },
                { role: "assistant", content: "Hi!" },
            ];
            const saved = saveSession(conversation, { id: "test-session" });
            const loaded = loadSession("test-session");
            expect(loaded).not.toBeNull();
            expect(loaded).toEqual(saved);
        });
        it("should return null for non-existent session", () => {
            const loaded = loadSession("non-existent");
            expect(loaded).toBeNull();
        });
        it("should handle malformed JSON gracefully", () => {
            const sessionsDir = join(testDir, "sessions");
            mkdirSync(sessionsDir, { recursive: true });
            // Write malformed JSON
            const filePath = join(sessionsDir, "malformed.json");
            Bun.write(filePath, "{ invalid json }");
            const loaded = loadSession("malformed");
            expect(loaded).toBeNull();
        });
        it("should preserve all session fields", () => {
            const conversation = [
                { role: "user", content: "Test" },
            ];
            const saved = saveSession(conversation, {
                id: "full-test",
                title: "Full Test",
                variant: "custom",
                modelId: "openai/gpt-4o",
            });
            const loaded = loadSession("full-test");
            expect(loaded?.id).toBe("full-test");
            expect(loaded?.title).toBe("Full Test");
            expect(loaded?.variant).toBe("custom");
            expect(loaded?.modelId).toBe("openai/gpt-4o");
            expect(loaded?.conversation).toEqual(conversation);
            expect(loaded?.createdAt).toBe(saved.createdAt);
            expect(loaded?.updatedAt).toBe(saved.updatedAt);
        });
    });
    describe("listSessions", () => {
        it("should return empty list when no sessions exist", () => {
            const sessions = listSessions();
            expect(sessions).toEqual([]);
        });
        it("should list all sessions", () => {
            saveSession([{ role: "user", content: "Session 1" }], {
                id: "sess-1",
                title: "Session 1",
            });
            saveSession([{ role: "user", content: "Session 2" }], {
                id: "sess-2",
                title: "Session 2",
            });
            saveSession([{ role: "user", content: "Session 3" }], {
                id: "sess-3",
                title: "Session 3",
            });
            const sessions = listSessions();
            expect(sessions.length).toBe(3);
            expect(sessions.map((s) => s.id)).toContain("sess-1");
            expect(sessions.map((s) => s.id)).toContain("sess-2");
            expect(sessions.map((s) => s.id)).toContain("sess-3");
        });
        it("should not include conversation in list", () => {
            saveSession([{ role: "user", content: "Test" }], {
                id: "test-session",
            });
            const sessions = listSessions();
            expect(sessions.length).toBe(1);
            expect("conversation" in sessions[0]).toBe(false);
        });
        it("should sort sessions by updatedAt descending", async () => {
            // Create sessions with delays
            saveSession([{ role: "user", content: "First" }], {
                id: "first",
            });
            await new Promise((resolve) => setTimeout(resolve, 10));
            saveSession([{ role: "user", content: "Second" }], {
                id: "second",
            });
            await new Promise((resolve) => setTimeout(resolve, 10));
            saveSession([{ role: "user", content: "Third" }], {
                id: "third",
            });
            const sessions = listSessions();
            expect(sessions[0].id).toBe("third");
            expect(sessions[1].id).toBe("second");
            expect(sessions[2].id).toBe("first");
        });
        it("should handle malformed session files", () => {
            saveSession([{ role: "user", content: "Valid" }], {
                id: "valid",
            });
            // Create malformed file
            const sessionsDir = join(testDir, "sessions");
            mkdirSync(sessionsDir, { recursive: true });
            Bun.write(join(sessionsDir, "invalid.json"), "{ invalid }");
            const sessions = listSessions();
            // Should only return valid sessions
            expect(sessions.length).toBe(1);
            expect(sessions[0].id).toBe("valid");
        });
        it("should return correct metadata fields", () => {
            const conversation = [
                { role: "user", content: "Test" },
            ];
            const saved = saveSession(conversation, {
                id: "metadata-test",
                title: "Metadata Test",
                variant: "test-variant",
                modelId: "test-model",
            });
            const sessions = listSessions();
            expect(sessions.length).toBe(1);
            expect(sessions[0].id).toBe("metadata-test");
            expect(sessions[0].title).toBe("Metadata Test");
            expect(sessions[0].variant).toBe("test-variant");
            expect(sessions[0].modelId).toBe("test-model");
            expect(sessions[0].createdAt).toBe(saved.createdAt);
            expect(sessions[0].updatedAt).toBe(saved.updatedAt);
        });
    });
    describe("deleteSession", () => {
        it("should delete an existing session", () => {
            saveSession([{ role: "user", content: "Test" }], {
                id: "delete-me",
            });
            const deleted = deleteSession("delete-me");
            expect(deleted).toBe(true);
            // Verify file is gone
            const sessionsDir = join(testDir, "sessions");
            expect(existsSync(join(sessionsDir, "delete-me.json"))).toBe(false);
        });
        it("should return false for non-existent session", () => {
            const deleted = deleteSession("non-existent");
            expect(deleted).toBe(false);
        });
        it("should remove session from list", () => {
            saveSession([{ role: "user", content: "Keep" }], {
                id: "keep",
            });
            saveSession([{ role: "user", content: "Delete" }], {
                id: "delete",
            });
            deleteSession("delete");
            const sessions = listSessions();
            expect(sessions.length).toBe(1);
            expect(sessions[0].id).toBe("keep");
        });
    });
    describe("clearOldSessions", () => {
        it("should delete old sessions when exceeding keep count", () => {
            // Create more sessions than keepCount
            for (let i = 0; i < 10; i++) {
                saveSession([{ role: "user", content: `Session ${i}` }], {
                    id: `sess-${i}`,
                });
            }
            const deleted = clearOldSessions(5);
            expect(deleted).toBe(5);
            const sessions = listSessions();
            expect(sessions.length).toBe(5);
        });
        it("should not delete sessions when under keep count", () => {
            for (let i = 0; i < 3; i++) {
                saveSession([{ role: "user", content: `Session ${i}` }], {
                    id: `sess-${i}`,
                });
            }
            const deleted = clearOldSessions(10);
            expect(deleted).toBe(0);
            const sessions = listSessions();
            expect(sessions.length).toBe(3);
        });
        it("should keep most recent sessions", async () => {
            // Create sessions with delays
            for (let i = 0; i < 10; i++) {
                saveSession([{ role: "user", content: `Session ${i}` }], {
                    id: `sess-${i}`,
                });
                await new Promise((resolve) => setTimeout(resolve, 5));
            }
            clearOldSessions(5);
            const sessions = listSessions();
            // Should keep last 5 (most recent)
            expect(sessions.length).toBe(5);
            expect(sessions[0].id).toBe("sess-9");
            expect(sessions[4].id).toBe("sess-5");
        });
        it("should use default keep count when not specified", () => {
            // Create 60 sessions (more than default 50)
            for (let i = 0; i < 60; i++) {
                saveSession([{ role: "user", content: `Session ${i}` }], {
                    id: `sess-${i}`,
                });
            }
            const deleted = clearOldSessions();
            expect(deleted).toBe(10); // 60 - 50 = 10
            const sessions = listSessions();
            expect(sessions.length).toBe(50);
        });
    });
    describe("Session Persistence", () => {
        it("should persist session across reloads", () => {
            const conversation = [
                { role: "user", content: "Persistent" },
            ];
            const saved = saveSession(conversation, { id: "persist-test" });
            // Reload session
            const loaded = loadSession("persist-test");
            expect(loaded).toEqual(saved);
        });
        it("should preserve conversation structure", () => {
            const conversation = [
                { role: "user", content: "User message" },
                { role: "assistant", content: "Assistant response" },
                {
                    role: "tool",
                    toolCallId: "call_123",
                    content: "Tool output",
                },
            ];
            saveSession(conversation, { id: "structure-test" });
            const loaded = loadSession("structure-test");
            expect(loaded?.conversation).toEqual(conversation);
        });
        it("should handle long conversations", () => {
            const conversation = [];
            for (let i = 0; i < 100; i++) {
                if (i % 2 === 0) {
                    conversation.push({
                        role: "user",
                        content: `Message ${i}`,
                    });
                }
                else {
                    conversation.push({
                        role: "assistant",
                        content: `Response ${i}`,
                    });
                }
            }
            const saved = saveSession(conversation, { id: "long-conversation" });
            const loaded = loadSession("long-conversation");
            expect(loaded?.conversation.length).toBe(100);
            expect(loaded).toEqual(saved);
        });
    });
    describe("Edge Cases", () => {
        it("should handle empty conversation", () => {
            const session = saveSession([], { id: "empty" });
            expect(session.conversation).toEqual([]);
            expect(session.title).toBe("Untitled Session");
        });
        it("should handle special characters in title", () => {
            const conversation = [
                { role: "user", content: "Test with special chars: <>&\"'" },
            ];
            const session = saveSession(conversation, { id: "special" });
            expect(session.title).toContain("special chars");
        });
        it("should handle Unicode characters", () => {
            const conversation = [
                { role: "user", content: "Hello 你好 مرحبا 안녕하세요" },
            ];
            const session = saveSession(conversation, { id: "unicode" });
            expect(session.title).toContain("你好");
        });
        it("should handle multiple saves with same ID", () => {
            const conversation1 = [{ role: "user", content: "V1" }];
            saveSession(conversation1, { id: "multi-save" });
            const conversation2 = [{ role: "user", content: "V2" }];
            saveSession(conversation2, { id: "multi-save" });
            const loaded = loadSession("multi-save");
            expect(loaded?.conversation[0].content).toBe("V2");
        });
    });
});
