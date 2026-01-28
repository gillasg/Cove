import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { Permissions } from "../Permissions";
import { resolve } from "node:path";
import { mkdtempSync, rmdirSync } from "node:fs";
describe("Permissions", () => {
    describe("isPathInsideWorkspace", () => {
        let tempDir;
        beforeEach(() => {
            // Create a temporary directory for testing
            tempDir = mkdtempSync("permissions-test-");
        });
        afterEach(() => {
            // Clean up temp directory
            try {
                rmdirSync(tempDir);
            }
            catch {
                // Ignore cleanup errors
            }
        });
        it("should return true when path is exactly the workspace root", () => {
            const result = Permissions.isPathInsideWorkspace(tempDir, tempDir);
            expect(result).toBe(true);
        });
        it("should return true when path is a direct child of workspace", () => {
            const childPath = resolve(tempDir, "child.txt");
            const result = Permissions.isPathInsideWorkspace(childPath, tempDir);
            expect(result).toBe(true);
        });
        it("should return true when path is a nested child of workspace", () => {
            const nestedPath = resolve(tempDir, "subdir", "nested", "file.txt");
            const result = Permissions.isPathInsideWorkspace(nestedPath, tempDir);
            expect(result).toBe(true);
        });
        it("should return true when path has relative components but is inside workspace", () => {
            const childPath = resolve(tempDir, "child.txt");
            const result = Permissions.isPathInsideWorkspace(childPath, tempDir);
            expect(result).toBe(true);
        });
        it("should return false when path is outside workspace", () => {
            const outsidePath = resolve(tempDir, "..", "other");
            const result = Permissions.isPathInsideWorkspace(outsidePath, tempDir);
            expect(result).toBe(false);
        });
        it("should return false when path is sibling of workspace", () => {
            const siblingPath = resolve(tempDir, "..", "sibling");
            const result = Permissions.isPathInsideWorkspace(siblingPath, tempDir);
            expect(result).toBe(false);
        });
        it("should handle absolute paths correctly", () => {
            const absWorkspace = resolve(tempDir);
            const absChild = resolve(tempDir, "abs-child.txt");
            const result = Permissions.isPathInsideWorkspace(absChild, absWorkspace);
            expect(result).toBe(true);
        });
        it("should handle paths that resolve to same location", () => {
            const workspace = tempDir;
            const samePath = resolve(tempDir, ".", ".");
            const result = Permissions.isPathInsideWorkspace(samePath, workspace);
            expect(result).toBe(true);
        });
        it("should reject path that is a prefix but not inside workspace", () => {
            const otherPath = tempDir + "-extra";
            const result = Permissions.isPathInsideWorkspace(otherPath, tempDir);
            expect(result).toBe(false);
        });
        it("should handle trailing slash in workspace root", () => {
            const childPath = resolve(tempDir, "child.txt");
            const workspaceWithSlash = tempDir + "/";
            const result = Permissions.isPathInsideWorkspace(childPath, workspaceWithSlash);
            expect(result).toBe(true);
        });
        it("should reject path that starts with workspace name but is different", () => {
            const childPath = resolve(tempDir + "2", "child.txt");
            const result = Permissions.isPathInsideWorkspace(childPath, tempDir);
            expect(result).toBe(false);
        });
    });
});
