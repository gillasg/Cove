import { describe, it, expect } from "bun:test";
import { RETRY_CONFIG, isRetryableNetworkError, getRetryDelay, sleep } from "../RetryConfig";
describe("RETRY_CONFIG", () => {
    it("should have maxAutoRetries configured", () => {
        expect(typeof RETRY_CONFIG.maxAutoRetries).toBe("number");
        expect(RETRY_CONFIG.maxAutoRetries).toBeGreaterThanOrEqual(0);
    });
    it("should have retryable errors array", () => {
        expect(Array.isArray(RETRY_CONFIG.retryableErrors)).toBe(true);
        expect(RETRY_CONFIG.retryableErrors.length).toBeGreaterThan(0);
    });
    it("should include common network errors", () => {
        const errorLower = RETRY_CONFIG.retryableErrors.map((e) => e.toLowerCase());
        expect(errorLower).toContain("econnreset");
        expect(errorLower).toContain("etimedout");
        expect(errorLower).toContain("enotfound");
        expect(errorLower).toContain("econnrefused");
    });
});
describe("isRetryableNetworkError", () => {
    it("should identify ECONNRESET as retryable", () => {
        expect(isRetryableNetworkError("ECONNRESET")).toBe(true);
        expect(isRetryableNetworkError("Error: ECONNRESET")).toBe(true);
        expect(isRetryableNetworkError("econnreset")).toBe(true);
    });
    it("should identify ETIMEDOUT as retryable", () => {
        expect(isRetryableNetworkError("ETIMEDOUT")).toBe(true);
        expect(isRetryableNetworkError("Connection ETIMEDOUT")).toBe(true);
    });
    it("should identify ENETUNREACH as retryable", () => {
        expect(isRetryableNetworkError("ENETUNREACH")).toBe(true);
    });
    it("should identify ENOTFOUND as retryable", () => {
        expect(isRetryableNetworkError("ENOTFOUND")).toBe(true);
        expect(isRetryableNetworkError("getaddrinfo ENOTFOUND")).toBe(true);
    });
    it("should identify ECONNREFUSED as retryable", () => {
        expect(isRetryableNetworkError("ECONNREFUSED")).toBe(true);
    });
    it("should identify 'File busy' as retryable", () => {
        expect(isRetryableNetworkError("File busy")).toBe(true);
        expect(isRetryableNetworkError("Error: File busy")).toBe(true);
    });
    it("should identify 'Locked' as retryable", () => {
        expect(isRetryableNetworkError("Locked")).toBe(true);
    });
    it("should identify EAGAIN as retryable", () => {
        expect(isRetryableNetworkError("EAGAIN")).toBe(true);
    });
    it("should identify EBUSY as retryable", () => {
        expect(isRetryableNetworkError("EBUSY")).toBe(true);
    });
    it("should identify 'Resource temporarily unavailable' as retryable", () => {
        expect(isRetryableNetworkError("Resource temporarily unavailable")).toBe(true);
    });
    it("should identify 'socket hang up' as retryable", () => {
        expect(isRetryableNetworkError("socket hang up")).toBe(true);
    });
    it("should identify 'network timeout' as retryable", () => {
        expect(isRetryableNetworkError("network timeout")).toBe(true);
    });
    it("should be case insensitive", () => {
        expect(isRetryableNetworkError("ECONNRESET")).toBe(true);
        expect(isRetryableNetworkError("econnreset")).toBe(true);
        expect(isRetryableNetworkError("EcoNnReSeT")).toBe(true);
    });
    it("should return false for non-retryable errors", () => {
        expect(isRetryableNetworkError("ENOENT")).toBe(false);
        expect(isRetryableNetworkError("EACCES")).toBe(false);
        expect(isRetryableNetworkError("SyntaxError")).toBe(false);
        expect(isRetryableNetworkError("User not found")).toBe(false);
        expect(isRetryableNetworkError("")).toBe(false);
    });
    it("should handle error messages with retryable patterns", () => {
        expect(isRetryableNetworkError("Request failed: ETIMEDOUT")).toBe(true);
        expect(isRetryableNetworkError("Network error: socket hang up")).toBe(true);
        expect(isRetryableNetworkError("File operation failed: File busy")).toBe(true);
    });
    it("should handle partial matches", () => {
        expect(isRetryableNetworkError("Error: ETIMEDOUT - connection timeout")).toBe(true);
        expect(isRetryableNetworkError("Process EBUSY: cannot lock file")).toBe(true);
    });
});
describe("getRetryDelay", () => {
    it("should return 1000ms for attempt 0", () => {
        expect(getRetryDelay(0)).toBe(1000);
    });
    it("should return 2000ms for attempt 1", () => {
        expect(getRetryDelay(1)).toBe(2000);
    });
    it("should return 4000ms for attempt 2", () => {
        expect(getRetryDelay(2)).toBe(4000);
    });
    it("should return 8000ms for attempt 3", () => {
        expect(getRetryDelay(3)).toBe(8000);
    });
    it("should cap at 10000ms", () => {
        expect(getRetryDelay(4)).toBe(10000); // Would be 16000, capped at 10000
        expect(getRetryDelay(5)).toBe(10000); // Would be 32000, capped at 10000
        expect(getRetryDelay(10)).toBe(10000); // Would be much larger, capped at 10000
    });
    it("should follow exponential backoff pattern", () => {
        const delays = [getRetryDelay(0), getRetryDelay(1), getRetryDelay(2), getRetryDelay(3)];
        expect(delays).toEqual([1000, 2000, 4000, 8000]);
    });
});
describe("sleep", () => {
    it("should resolve after specified milliseconds", async () => {
        const start = Date.now();
        await sleep(100);
        const elapsed = Date.now() - start;
        expect(elapsed).toBeGreaterThanOrEqual(95); // Allow small margin
        expect(elapsed).toBeLessThan(150); // Allow small margin
    });
    it("should handle zero delay", async () => {
        const start = Date.now();
        await sleep(0);
        const elapsed = Date.now() - start;
        expect(elapsed).toBeLessThan(50);
    });
    it("should handle negative delay", async () => {
        await expect(sleep(-100)).resolves.toBeUndefined();
    });
    it("should resolve to undefined", async () => {
        const result = await sleep(10);
        expect(result).toBeUndefined();
    });
    it("should work with async/await", async () => {
        let executed = false;
        setTimeout(() => {
            executed = true;
        }, 50);
        await sleep(100);
        expect(executed).toBe(true);
    });
    it("should work with Promise.all", async () => {
        const start = Date.now();
        await Promise.all([sleep(50), sleep(75), sleep(100)]);
        const elapsed = Date.now() - start;
        expect(elapsed).toBeGreaterThanOrEqual(95);
        expect(elapsed).toBeLessThan(150);
    });
});
