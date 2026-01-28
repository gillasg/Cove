import { describe, it, expect, beforeEach } from "bun:test";
import { Logger } from "../Logger";
describe("Logger", () => {
    beforeEach(() => {
        // Reset logger state before each test
        Logger.setEnabled(false);
    });
    describe("setEnabled", () => {
        it("should enable logging when set to true", () => {
            Logger.setEnabled(true);
            // Since we can't directly test enabled state, we verify it doesn't throw
            expect(() => Logger.debug("test")).not.toThrow();
        });
        it("should disable logging when set to false", () => {
            Logger.setEnabled(true);
            Logger.setEnabled(false);
            // Should not throw even when disabled
            expect(() => Logger.debug("test")).not.toThrow();
        });
    });
    describe("toggle", () => {
        it("should toggle enabled state from false to true", () => {
            Logger.setEnabled(false);
            const result = Logger.toggle();
            expect(result).toBe(true);
        });
        it("should toggle enabled state from true to false", () => {
            Logger.setEnabled(true);
            const result = Logger.toggle();
            expect(result).toBe(false);
        });
    });
    describe("debug", () => {
        it("should not throw when disabled", () => {
            Logger.setEnabled(false);
            expect(() => Logger.debug("test message")).not.toThrow();
        });
        it("should not throw when enabled", () => {
            Logger.setEnabled(true);
            expect(() => Logger.debug("test message")).not.toThrow();
        });
        it("should accept message with data payload", () => {
            Logger.setEnabled(true);
            expect(() => Logger.debug("test message", { key: "value" })).not.toThrow();
        });
        it("should handle empty data payload", () => {
            Logger.setEnabled(true);
            expect(() => Logger.debug("test message", undefined)).not.toThrow();
        });
    });
    describe("llm", () => {
        it("should not throw when disabled", () => {
            Logger.setEnabled(false);
            expect(() => Logger.llm("llm message")).not.toThrow();
        });
        it("should not throw when enabled", () => {
            Logger.setEnabled(true);
            expect(() => Logger.llm("llm message")).not.toThrow();
        });
        it("should accept message with data payload", () => {
            Logger.setEnabled(true);
            expect(() => Logger.llm("llm message", { model: "gpt-4" })).not.toThrow();
        });
    });
    describe("tool", () => {
        it("should not throw when disabled", () => {
            Logger.setEnabled(false);
            expect(() => Logger.tool("read", {})).not.toThrow();
        });
        it("should not throw when enabled", () => {
            Logger.setEnabled(true);
            expect(() => Logger.tool("read", {})).not.toThrow();
        });
        it("should accept tool name, args, and result", () => {
            Logger.setEnabled(true);
            expect(() => Logger.tool("write", { path: "test.txt" }, { ok: true })).not.toThrow();
        });
        it("should handle complex args object", () => {
            Logger.setEnabled(true);
            const args = { path: "test.txt", content: "hello", mode: "overwrite" };
            expect(() => Logger.tool("edit", args)).not.toThrow();
        });
    });
});
