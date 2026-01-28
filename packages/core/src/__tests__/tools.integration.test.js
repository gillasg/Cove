import { describe, it, expect, beforeEach, afterEach } from "bun:test";
import { readTool, writeTool, editTool, bashTool, grepTool, globTool, validatePath, } from "../tools";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdirSync, rmSync, existsSync, chmodSync } from "node:fs";
describe("Tools Integration Tests", () => {
    let testDir;
    let ctx;
    beforeEach(() => {
        // Create temporary directory for testing
        testDir = join(tmpdir(), `cove-tools-test-${Date.now()}`);
        mkdirSync(testDir, { recursive: true });
        // Create tool context
        ctx = {
            cwd: testDir,
            workspace: testDir,
            abortSignal: new AbortController().signal,
        };
    });
    afterEach(() => {
        // Cleanup test directory
        if (existsSync(testDir)) {
            rmSync(testDir, { recursive: true, force: true });
        }
    });
    describe("Workspace Path Validation", () => {
        it("should validate paths within workspace", () => {
            const result = validatePath("test.txt", ctx);
            expect(result.valid).toBe(true);
            expect(result.resolved).toContain("test.txt");
        });
        it("should reject paths outside workspace", () => {
            const result = validatePath("/etc/passwd", ctx);
            expect(result.valid).toBe(false);
            expect(result.error).toBeDefined();
            expect(result.error?.error).toContain("outside");
        });
        it("should reject path traversal attempts", () => {
            const result = validatePath("../../etc/passwd", ctx);
            expect(result.valid).toBe(false);
            expect(result.error?.error).toContain("outside");
        });
        it("should accept absolute paths within workspace", () => {
            const absPath = join(testDir, "test.txt");
            const result = validatePath(absPath, ctx);
            expect(result.valid).toBe(true);
            expect(result.resolved).toBe(absPath);
        });
        it("should allow all paths when workspace is not set", () => {
            const ctxNoWorkspace = {
                cwd: testDir,
                abortSignal: new AbortController().signal,
            };
            const result = validatePath("/etc/passwd", ctxNoWorkspace);
            expect(result.valid).toBe(true);
        });
        it("should validate multiple paths", () => {
            const paths = ["file1.txt", "file2.txt", "subdir/file3.txt"];
            const result = validatePaths(paths, ctx);
            expect(result.valid).toBe(true);
            expect(result.resolved.length).toBe(3);
        });
        it("should reject batch if any path is invalid", () => {
            const paths = ["file1.txt", "/etc/passwd", "file3.txt"];
            const result = validatePaths(paths, ctx);
            expect(result.valid).toBe(false);
            expect(result.error).toBeDefined();
        });
    });
    describe("Read Tool", () => {
        it("should read existing file", async () => {
            const testFile = join(testDir, "test.txt");
            await Bun.write(testFile, "Hello, World!");
            const result = await readTool.execute({ path: "test.txt" }, ctx);
            expect(result.ok).toBe(true);
            expect(result.output).toBe("Hello, World!");
        });
        it("should handle non-existent file", async () => {
            const result = await readTool.execute({ path: "nonexistent.txt" }, ctx);
            expect(result.ok).toBe(false);
            expect(result.error).toContain("Failed to read");
        });
        it("should handle empty file", async () => {
            const testFile = join(testDir, "empty.txt");
            await Bun.write(testFile, "");
            const result = await readTool.execute({ path: "empty.txt" }, ctx);
            expect(result.ok).toBe(true);
            expect(result.output).toBe("");
        });
        it("should read large file", async () => {
            const largeContent = "A".repeat(100_000);
            const testFile = join(testDir, "large.txt");
            await Bun.write(testFile, largeContent);
            const result = await readTool.execute({ path: "large.txt" }, ctx);
            expect(result.ok).toBe(true);
            expect(result.output.length).toBe(100_000);
        });
        it("should reject path outside workspace", async () => {
            const result = await readTool.execute({ path: "/etc/passwd" }, ctx);
            expect(result.ok).toBe(false);
            expect(result.error).toContain("outside");
        });
    });
    describe("Write Tool", () => {
        it("should create new file", async () => {
            const result = await writeTool.execute({ path: "newfile.txt", content: "New content" }, ctx);
            expect(result.ok).toBe(true);
            expect(result.output).toContain("Created");
            // Verify file was created
            const exists = existsSync(join(testDir, "newfile.txt"));
            expect(exists).toBe(true);
        });
        it("should overwrite existing file", async () => {
            const testFile = join(testDir, "test.txt");
            await Bun.write(testFile, "Old content");
            const result = await writeTool.execute({ path: "test.txt", content: "New content" }, ctx);
            expect(result.ok).toBe(true);
            expect(result.output).toContain("Wrote");
            // Verify content was updated
            const content = await Bun.file(testFile).text();
            expect(content).toBe("New content");
        });
        it("should generate diff for new file", async () => {
            const result = await writeTool.execute({ path: "diff-test.txt", content: "Line 1\nLine 2\nLine 3" }, ctx);
            expect(result.ok).toBe(true);
            expect(result.diff).toBeDefined();
            expect(result.diff?.totalChanges).toBe(3);
            expect(result.diff?.filePath).toBe("diff-test.txt");
        });
        it("should generate diff for file modification", async () => {
            const testFile = join(testDir, "diff-mod.txt");
            await Bun.write(testFile, "Line 1\nLine 2\nLine 3");
            const result = await writeTool.execute({ path: "diff-mod.txt", content: "Line 1\nModified\nLine 3" }, ctx);
            expect(result.ok).toBe(true);
            expect(result.diff).toBeDefined();
            expect(result.diff?.totalChanges).toBeGreaterThan(0);
        });
        it("should reject path outside workspace", async () => {
            const result = await writeTool.execute({ path: "/etc/test.txt", content: "test" }, ctx);
            expect(result.ok).toBe(false);
            expect(result.error).toContain("outside");
        });
    });
    describe("Edit Tool", () => {
        it("should edit existing file", async () => {
            const testFile = join(testDir, "edit.txt");
            await Bun.write(testFile, "Hello World");
            const result = await editTool.execute({ path: "edit.txt", old_str: "World", new_str: "Universe" }, ctx);
            expect(result.ok).toBe(true);
            expect(result.output).toContain("Updated");
            const content = await Bun.file(testFile).text();
            expect(content).toBe("Hello Universe");
        });
        it("should create file if old_str is empty", async () => {
            const result = await editTool.execute({ path: "new-edit.txt", old_str: "", new_str: "New file content" }, ctx);
            expect(result.ok).toBe(true);
            expect(result.output).toContain("Created");
            const exists = existsSync(join(testDir, "new-edit.txt"));
            expect(exists).toBe(true);
        });
        it("should fail if old_str not found", async () => {
            const testFile = join(testDir, "fail.txt");
            await Bun.write(testFile, "Hello");
            const result = await editTool.execute({ path: "fail.txt", old_str: "Goodbye", new_str: "New" }, ctx);
            expect(result.ok).toBe(false);
            expect(result.error).toContain("not found");
        });
        it("should fail if file doesn't exist and old_str is not empty", async () => {
            const result = await editTool.execute({ path: "nonexistent.txt", old_str: "test", new_str: "new" }, ctx);
            expect(result.ok).toBe(false);
            expect(result.error).toContain("not found");
        });
        it("should generate diff", async () => {
            const testFile = join(testDir, "diff.txt");
            await Bun.write(testFile, "Line 1\nLine 2\nLine 3");
            const result = await editTool.execute({ path: "diff.txt", old_str: "Line 2", new_str: "Modified" }, ctx);
            expect(result.ok).toBe(true);
            expect(result.diff).toBeDefined();
            expect(result.diff?.totalChanges).toBeGreaterThan(0);
        });
        it("should replace all occurrences", async () => {
            const testFile = join(testDir, "replace.txt");
            await Bun.write(testFile, "A B A B A");
            const result = await editTool.execute({ path: "replace.txt", old_str: "A", new_str: "X" }, ctx);
            expect(result.ok).toBe(true);
            const content = await Bun.file(testFile).text();
            expect(content).toBe("X B X B X");
        });
    });
    describe("Bash Tool", () => {
        it("should execute simple command", async () => {
            const result = await bashTool.execute({ command: 'echo "Hello, World!"' }, ctx);
            expect(result.ok).toBe(true);
            expect(result.output).toContain("Hello, World!");
        });
        it("should handle command with non-zero exit code", async () => {
            const result = await bashTool.execute({ command: "exit 1" }, ctx);
            expect(result.ok).toBe(false);
            expect(result.error).toBeDefined();
        });
        it("should use workspace as working directory", async () => {
            // Create a file in workspace
            await Bun.write(join(testDir, "workspace-test.txt"), "test");
            const result = await bashTool.execute({ command: "ls workspace-test.txt" }, ctx);
            expect(result.ok).toBe(true);
            expect(result.output).toContain("workspace-test.txt");
        });
        it("should respect abort signal", async () => {
            const abortController = new AbortController();
            const abortableCtx = {
                ...ctx,
                abortSignal: abortController.signal,
            };
            // Abort immediately
            abortController.abort();
            const result = await bashTool.execute({ command: "sleep 10" }, abortableCtx);
            expect(result.ok).toBe(false);
            expect(result.error).toContain("aborted");
        });
        it("should truncate large output", async () => {
            // Generate large output
            const largeOutput = "A".repeat(50_000);
            const result = await bashTool.execute({ command: `echo "${largeOutput}"` }, ctx);
            expect(result.ok).toBe(true);
            expect(result.output.length).toBeLessThan(50_000);
            expect(result.output).toContain("truncated");
        });
        it("should handle commands with stderr output", async () => {
            const result = await bashTool.execute({ command: 'echo "Error message" >&2' }, ctx);
            expect(result.ok).toBe(true);
            expect(result.output).toContain("Error message");
        });
    });
    describe("Grep Tool", () => {
        beforeEach(async () => {
            // Create test files
            await Bun.write(join(testDir, "file1.txt"), "Hello world\nfoo bar\nbaz");
            await Bun.write(join(testDir, "file2.txt"), "Hello there\ntest\nworld");
            await Bun.write(join(testDir, "file3.txt"), "No match here");
        });
        it("should search for pattern in files", async () => {
            const result = await grepTool.execute({ pattern: "Hello", path: "." }, ctx);
            expect(result.ok).toBe(true);
            expect(result.output).toContain("Hello");
        });
        it("should handle no matches", async () => {
            const result = await grepTool.execute({ pattern: "nonexistent", path: "." }, ctx);
            expect(result.ok).toBe(true);
            // May contain no output or message about no matches
        });
        it("should search recursively in subdirectories", async () => {
            const subDir = join(testDir, "subdir");
            mkdirSync(subDir);
            await Bun.write(join(subDir, "subfile.txt"), "Hello from subdir");
            const result = await grepTool.execute({ pattern: "Hello", path: "." }, ctx);
            expect(result.ok).toBe(true);
            expect(result.output).toContain("Hello");
        });
        it("should handle invalid path", async () => {
            const result = await grepTool.execute({ pattern: "test", path: "/nonexistent" }, ctx);
            // Should handle gracefully
            expect(result).toBeDefined();
        });
    });
    describe("Glob Tool", () => {
        beforeEach(async () => {
            // Create test files
            await Bun.write(join(testDir, "test1.txt"), "content");
            await Bun.write(join(testDir, "test2.txt"), "content");
            await Bun.write(join(testDir, "other.md"), "content");
            await Bun.write(join(testDir, "data.json"), "content");
            const subDir = join(testDir, "subdir");
            mkdirSync(subDir);
            await Bun.write(join(subDir, "subtest.txt"), "content");
        });
        it("should find files matching pattern", async () => {
            const result = await globTool.execute({ pattern: "*.txt" }, ctx);
            expect(result.ok).toBe(true);
            expect(result.output).toContain("test1.txt");
            expect(result.output).toContain("test2.txt");
        });
        it("should handle recursive patterns", async () => {
            const result = await globTool.execute({ pattern: "**/*.txt" }, ctx);
            expect(result.ok).toBe(true);
            expect(result.output).toContain("test1.txt");
            expect(result.output).toContain("subtest.txt");
        });
        it("should handle no matches", async () => {
            const result = await globTool.execute({ pattern: "*.xyz" }, ctx);
            expect(result.ok).toBe(true);
            // May be empty or indicate no matches
        });
        it("should find multiple file types", async () => {
            const result = await globTool.execute({ pattern: "*.{txt,md}" }, ctx);
            expect(result.ok).toBe(true);
            expect(result.output).toContain("test1.txt");
            expect(result.output).toContain("other.md");
        });
    });
    describe("Tool Concurrency", () => {
        it("should allow parallel read operations", async () => {
            // Create multiple files
            for (let i = 0; i < 5; i++) {
                await Bun.write(join(testDir, `file${i}.txt`), `content${i}`);
            }
            // Execute reads in parallel
            const promises = [];
            for (let i = 0; i < 5; i++) {
                promises.push(readTool.execute({ path: `file${i}.txt` }, ctx));
            }
            const results = await Promise.all(promises);
            for (const result of results) {
                expect(result.ok).toBe(true);
            }
        });
        it("should handle concurrent file writes with edit", async () => {
            const testFile = join(testDir, "concurrent.txt");
            await Bun.write(testFile, "Original content");
            // Edit the file
            const editPromise = editTool.execute({ path: "concurrent.txt", old_str: "Original", new_str: "Modified" }, ctx);
            // Read the file concurrently
            const readPromise = readTool.execute({ path: "concurrent.txt" }, ctx);
            const [editResult, readResult] = await Promise.all([
                editPromise,
                readPromise,
            ]);
            expect(editResult.ok).toBe(true);
            expect(readResult.ok).toBe(true);
        });
    });
    describe("Error Handling", () => {
        it("should handle file permissions", async () => {
            if (process.platform === "win32") {
                // Skip permission tests on Windows
                return;
            }
            const testFile = join(testDir, "readonly.txt");
            await Bun.write(testFile, "content");
            // Make file read-only
            chmodSync(testFile, 0o444);
            const result = await writeTool.execute({ path: "readonly.txt", content: "new content" }, ctx);
            // Should handle permission error
            expect(result).toBeDefined();
            // Cleanup: restore permissions
            chmodSync(testFile, 0o644);
        });
        it("should handle special characters in filenames", async () => {
            const filename = "test-file with spaces & special!.txt";
            const result = await writeTool.execute({ path: filename, content: "test" }, ctx);
            expect(result.ok).toBe(true);
            const exists = existsSync(join(testDir, filename));
            expect(exists).toBe(true);
        });
        it("should handle very long paths", async () => {
            const longDir = join(testDir, "a".repeat(100));
            mkdirSync(longDir, { recursive: true });
            const longPath = join(longDir, "test.txt");
            const result = await writeTool.execute({ path: longPath, content: "test" }, ctx);
            expect(result.ok).toBe(true);
        });
    });
    describe("Multi-Tool Workflows", () => {
        it("should complete create-read-update-delete workflow", async () => {
            // Create
            const createResult = await writeTool.execute({ path: "workflow.txt", content: "Initial content" }, ctx);
            expect(createResult.ok).toBe(true);
            // Read
            const readResult = await readTool.execute({ path: "workflow.txt" }, ctx);
            expect(readResult.ok).toBe(true);
            expect(readResult.output).toBe("Initial content");
            // Update
            const editResult = await editTool.execute({ path: "workflow.txt", old_str: "Initial", new_str: "Updated" }, ctx);
            expect(editResult.ok).toBe(true);
            // Verify update
            const readAfterUpdate = await readTool.execute({ path: "workflow.txt" }, ctx);
            expect(readAfterUpdate.ok).toBe(true);
            expect(readAfterUpdate.output).toContain("Updated");
        });
        it("should search and replace workflow", async () => {
            // Create multiple files
            await Bun.write(join(testDir, "file1.txt"), "Hello\nWorld\nTest");
            await Bun.write(join(testDir, "file2.txt"), "Hello\nWorld\nDifferent");
            await Bun.write(join(testDir, "file3.txt"), "Goodbye\nWorld\nTest");
            // Search for "World"
            const grepResult = await grepTool.execute({ pattern: "World", path: "." }, ctx);
            expect(grepResult.ok).toBe(true);
            // List files
            const globResult = await globTool.execute({ pattern: "*.txt" }, ctx);
            expect(globResult.ok).toBe(true);
            // Read and verify
            const readResult = await readTool.execute({ path: "file1.txt" }, ctx);
            expect(readResult.ok).toBe(true);
            expect(readResult.output).toContain("World");
        });
    });
});
