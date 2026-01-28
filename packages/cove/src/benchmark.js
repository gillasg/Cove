/**
 * Benchmark Runner for Cove
 * Runs benchmark tasks and generates reports.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { join, resolve, dirname, relative, isAbsolute } from "node:path";
import { tmpdir } from "node:os";
// Timeout constants for setup and verification commands
const SETUP_COMMAND_TIMEOUT_MS = 30_000;
const VERIFY_COMMAND_TIMEOUT_MS = 30_000;
/**
 * Validates that a path is safe for benchmark operations.
 * Rejects paths that could escape the workspace.
 */
function validateBenchmarkPath(filePath, workspace) {
    // Reject absolute paths
    if (filePath.startsWith("/") || filePath.startsWith("\\")) {
        throw new Error(`Invalid path "${filePath}": absolute paths not allowed`);
    }
    // Reject paths with ..
    if (filePath.includes("..")) {
        throw new Error(`Invalid path "${filePath}": parent directory traversal not allowed`);
    }
    // Resolve and verify it's within workspace
    const resolved = join(workspace, filePath);
    const rel = relative(workspace, resolved);
    if (rel.startsWith("..") || isAbsolute(rel)) {
        throw new Error(`Invalid path "${filePath}": escapes workspace boundary`);
    }
    return resolved;
}
/**
 * Runs a command with a timeout.
 */
async function runCommandWithTimeout(command, cwd, timeoutMs) {
    const proc = Bun.spawn(["bash", "-c", command], {
        cwd,
        stdout: "pipe",
        stderr: "pipe",
    });
    const timeout = setTimeout(() => {
        proc.kill();
    }, timeoutMs);
    try {
        const [stdout, stderr] = await Promise.all([
            new Response(proc.stdout).text(),
            new Response(proc.stderr).text(),
        ]);
        clearTimeout(timeout);
        const exitCode = await proc.exited;
        return { exitCode, stdout, stderr };
    }
    catch (e) {
        clearTimeout(timeout);
        throw new Error(`Command failed: ${e}`);
    }
}
/**
 * Captures environment info for reproducibility.
 */
async function captureEnvironment() {
    let gitSha = "unknown";
    try {
        const proc = Bun.spawn(["git", "rev-parse", "--short", "HEAD"], {
            stdout: "pipe",
            stderr: "pipe",
        });
        gitSha = (await new Response(proc.stdout).text()).trim() || "unknown";
    }
    catch {
        // ignore
    }
    return {
        bunVersion: Bun.version,
        platform: process.platform,
        arch: process.arch,
        coveVersion: "0.1.0",
        gitSha,
    };
}
/**
 * Saves debugging artifacts when a task fails.
 */
async function saveFailureArtifacts(workspace, conversation, verificationOutput) {
    const artifactsDir = join(workspace, "artifacts");
    mkdirSync(artifactsDir, { recursive: true });
    // Save conversation
    writeFileSync(join(artifactsDir, "conversation.json"), JSON.stringify(conversation, null, 2));
    // Save verification output
    writeFileSync(join(artifactsDir, "verification.log"), verificationOutput);
}
const COLORS = {
    reset: "\x1b[0m",
    bold: "\x1b[1m",
    dim: "\x1b[2m",
    red: "\x1b[31m",
    green: "\x1b[32m",
    yellow: "\x1b[33m",
    blue: "\x1b[34m",
    cyan: "\x1b[36m",
};
function log(msg) {
    console.error(msg);
}
function logTask(taskId, status, detail) {
    const icon = status === "running" ? "⏳" : status === "passed" ? "✓" : "✗";
    const color = status === "running" ? COLORS.yellow : status === "passed" ? COLORS.green : COLORS.red;
    const suffix = detail ? ` ${COLORS.dim}(${detail})${COLORS.reset}` : "";
    log(`${color}${icon}${COLORS.reset} ${taskId}${suffix}`);
}
export async function runBenchmark(createAgent, options) {
    const startTime = Date.now();
    // Load tasks
    const tasksPath = resolve(options.tasksFile);
    if (!existsSync(tasksPath)) {
        throw new Error(`Tasks file not found: ${tasksPath}`);
    }
    let tasks;
    try {
        const content = readFileSync(tasksPath, "utf-8");
        const parsed = JSON.parse(content);
        tasks = Array.isArray(parsed) ? parsed : parsed.tasks ?? [];
    }
    catch (e) {
        throw new Error(`Failed to parse tasks file: ${e instanceof Error ? e.message : String(e)}`);
    }
    if (tasks.length === 0) {
        throw new Error("No tasks found in tasks file");
    }
    const repeatCount = options.repeat || 1;
    log(`${COLORS.bold}Running ${tasks.length} benchmark task(s)${repeatCount > 1 ? ` (${repeatCount}x each)` : ""}...${COLORS.reset}\n`);
    const results = [];
    for (const task of tasks) {
        const runResults = [];
        for (let run = 0; run < repeatCount; run++) {
            if (repeatCount > 1) {
                log(`  ${COLORS.dim}Run ${run + 1}/${repeatCount}...${COLORS.reset}`);
            }
            const result = await runTask(createAgent, task, options);
            runResults.push(result);
        }
        // For multiple runs, calculate aggregate and report variance
        if (repeatCount > 1) {
            const passCount = runResults.filter(r => r.passed).length;
            const avgDuration = runResults.reduce((sum, r) => sum + r.metrics.total_duration_ms, 0) / repeatCount;
            log(`  ${COLORS.cyan}Pass rate: ${passCount}/${repeatCount}, Avg duration: ${formatDuration(avgDuration)}${COLORS.reset}`);
        }
        // Use the last run result as the primary result
        const primaryResult = runResults[runResults.length - 1];
        results.push(primaryResult);
        logTask(task.id, primaryResult.passed ? "passed" : "failed", formatDuration(primaryResult.metrics.total_duration_ms));
    }
    // Build report
    const passedCount = results.filter((r) => r.passed).length;
    const failedCount = results.length - passedCount;
    const agent = await createAgent();
    const environment = await captureEnvironment();
    const report = {
        timestamp: new Date().toISOString(),
        model: agent.getModelId(),
        total_tasks: tasks.length,
        passed_tasks: passedCount,
        failed_tasks: failedCount,
        pass_rate: tasks.length > 0 ? passedCount / tasks.length : 0,
        aggregate_metrics: calculateAggregateMetrics(results),
        tasks: results,
        environment,
    };
    // Print summary
    printSummary(report);
    // Save report if requested
    if (options.reportFile) {
        const reportPath = resolve(options.reportFile);
        const reportDir = dirname(reportPath);
        if (!existsSync(reportDir)) {
            mkdirSync(reportDir, { recursive: true });
        }
        writeFileSync(reportPath, JSON.stringify(report, null, 2));
        log(`\n${COLORS.dim}Report saved to: ${reportPath}${COLORS.reset}`);
    }
    return report;
}
async function runTask(createAgent, task, options) {
    const taskStartTime = Date.now();
    // Create isolated workspace
    const workspace = join(tmpdir(), `cove-bench-${task.id}-${Date.now()}`);
    mkdirSync(workspace, { recursive: true });
    const turns = [];
    const verificationResults = [];
    let taskError;
    let agent;
    try {
        // Run setup
        if (task.setup) {
            await runSetup(task.setup, workspace);
        }
        // Execute turns
        agent = await createAgent(workspace);
        if (options.model) {
            agent.setModel(options.model);
        }
        // Track cumulative tool calls across all turns
        let cumulativeToolCalls = 0;
        for (const turn of task.turns) {
            const turnResult = await executeTurn(agent, turn.user, workspace, task.constraints);
            turns.push(turnResult);
            // Track cumulative tool calls
            cumulativeToolCalls += turnResult.metrics.tool_calls;
            // Check if we hit max tool calls (cumulative across all turns)
            if (task.constraints?.max_tool_calls &&
                cumulativeToolCalls > task.constraints.max_tool_calls) {
                taskError = `Exceeded max tool calls: ${cumulativeToolCalls} > ${task.constraints.max_tool_calls}`;
                break;
            }
        }
        // Run verification
        for (const verification of task.verify) {
            const result = await runVerification(verification, workspace);
            verificationResults.push(result);
        }
    }
    catch (e) {
        taskError = e instanceof Error ? e.message : String(e);
    }
    // Calculate task metrics
    const totalToolCalls = turns.reduce((sum, t) => sum + t.metrics.tool_calls, 0);
    const totalToolSuccesses = turns.reduce((sum, t) => sum + t.metrics.tool_successes, 0);
    const metrics = {
        total_duration_ms: Date.now() - taskStartTime,
        total_tool_calls: totalToolCalls,
        tool_success_rate: totalToolCalls > 0 ? totalToolSuccesses / totalToolCalls : 1,
        total_context_used: turns.length > 0 ? turns[turns.length - 1].metrics.context_used : 0,
        context_limit: turns.length > 0 ? turns[0].metrics.context_limit : 128000,
        turns_count: turns.length,
    };
    const passed = !taskError && verificationResults.every((v) => v.passed);
    // Save artifacts on failure for debugging
    if (!passed && agent) {
        try {
            const verificationOutput = verificationResults
                .filter(v => !v.passed)
                .map(v => `${v.verification.type}: ${v.error || "failed"}`)
                .join("\n");
            await saveFailureArtifacts(workspace, agent.getConversation(), verificationOutput || taskError || "Unknown failure");
        }
        catch {
            // Ignore artifact save errors
        }
    }
    // Cleanup workspace (keep on failure for debugging if verbose)
    if (!options.verbose || passed) {
        try {
            rmSync(workspace, { recursive: true, force: true });
        }
        catch {
            // Ignore cleanup errors
        }
    }
    return {
        id: task.id,
        passed,
        error: taskError,
        verification_results: verificationResults,
        turns,
        metrics,
        workspace: options.verbose && !passed ? workspace : "(cleaned)",
    };
}
async function runSetup(setup, workspace) {
    // Create files (with path validation)
    if (setup.files) {
        for (const [path, content] of Object.entries(setup.files)) {
            const fullPath = validateBenchmarkPath(path, workspace);
            const dir = dirname(fullPath);
            if (!existsSync(dir)) {
                mkdirSync(dir, { recursive: true });
            }
            writeFileSync(fullPath, content);
        }
    }
    // Run commands (with timeout)
    if (setup.commands) {
        for (const cmd of setup.commands) {
            const result = await runCommandWithTimeout(cmd, workspace, SETUP_COMMAND_TIMEOUT_MS);
            if (result.exitCode !== 0) {
                throw new Error(`Setup command failed: ${cmd}\n${result.stderr}`);
            }
        }
    }
}
async function executeTurn(agent, userMessage, workspace, constraints) {
    const startTime = Date.now();
    let toolCalls = 0;
    let toolSuccesses = 0;
    let toolFailures = 0;
    let response = "";
    let contextUsed = 0;
    let contextLimit = 128000;
    let contextPercent = 0;
    // Use agent.chatWithConstraints for better control
    const callbacks = {
        onChunk: (text) => {
            response += text;
        },
        onToolCall: (name, args, result) => {
            toolCalls++;
            if (result.ok) {
                toolSuccesses++;
            }
            else {
                toolFailures++;
            }
        },
    };
    // Create abort controller
    const controller = new AbortController();
    // Build run constraints from task constraints
    const runConstraints = {
        maxToolCalls: constraints?.max_tool_calls,
        maxIterations: constraints?.max_iterations,
        timeoutMs: constraints?.timeout_seconds ? constraints.timeout_seconds * 1000 : undefined,
        maxContextPercent: constraints?.max_context_percent,
    };
    const result = await agent.chatWithConstraints(userMessage, callbacks, controller.signal, runConstraints);
    response = result.response;
    toolCalls = result.metrics.toolCalls;
    // Get context usage
    const usage = agent.getContextUsage();
    contextUsed = usage.used;
    contextLimit = usage.limit;
    contextPercent = usage.percent;
    return {
        user: userMessage,
        response,
        metrics: {
            duration_ms: Date.now() - startTime,
            context_used: contextUsed,
            context_limit: contextLimit,
            context_percent: contextPercent,
            tool_calls: toolCalls,
            tool_successes: toolSuccesses,
            tool_failures: toolFailures,
        },
    };
}
async function runVerification(verification, workspace) {
    try {
        switch (verification.type) {
            case "command": {
                try {
                    const result = await runCommandWithTimeout(verification.cmd, workspace, VERIFY_COMMAND_TIMEOUT_MS);
                    const output = result.stdout + result.stderr;
                    return {
                        verification,
                        passed: result.exitCode === verification.expect_exit,
                        output,
                        error: result.exitCode !== verification.expect_exit
                            ? `Exit code ${result.exitCode}, expected ${verification.expect_exit}\n${result.stderr}`
                            : undefined,
                    };
                }
                catch (e) {
                    return {
                        verification,
                        passed: false,
                        error: `Command verification failed: ${e instanceof Error ? e.message : String(e)}`,
                    };
                }
            }
            case "file_exists": {
                try {
                    const fullPath = validateBenchmarkPath(verification.path, workspace);
                    const exists = existsSync(fullPath);
                    return {
                        verification,
                        passed: exists,
                        error: exists ? undefined : `File not found: ${verification.path}`,
                    };
                }
                catch (e) {
                    return {
                        verification,
                        passed: false,
                        error: `Path validation failed: ${e instanceof Error ? e.message : String(e)}`,
                    };
                }
            }
            case "file_contains": {
                try {
                    const fullPath = validateBenchmarkPath(verification.path, workspace);
                    if (!existsSync(fullPath)) {
                        return {
                            verification,
                            passed: false,
                            error: `File not found: ${verification.path}`,
                        };
                    }
                    const content = readFileSync(fullPath, "utf-8");
                    const regex = new RegExp(verification.pattern);
                    const matches = regex.test(content);
                    return {
                        verification,
                        passed: matches,
                        output: matches ? undefined : content.slice(0, 200),
                        error: matches ? undefined : `Pattern not found: ${verification.pattern}`,
                    };
                }
                catch (e) {
                    return {
                        verification,
                        passed: false,
                        error: `Verification failed: ${e instanceof Error ? e.message : String(e)}`,
                    };
                }
            }
            case "file_not_contains": {
                try {
                    const fullPath = validateBenchmarkPath(verification.path, workspace);
                    if (!existsSync(fullPath)) {
                        return {
                            verification,
                            passed: true,
                        };
                    }
                    const content = readFileSync(fullPath, "utf-8");
                    const regex = new RegExp(verification.pattern);
                    const matches = regex.test(content);
                    return {
                        verification,
                        passed: !matches,
                        error: !matches ? undefined : `Pattern found but should not be: ${verification.pattern}`,
                    };
                }
                catch (e) {
                    return {
                        verification,
                        passed: false,
                        error: `Verification failed: ${e instanceof Error ? e.message : String(e)}`,
                    };
                }
            }
            case "file_equals": {
                try {
                    const fullPath = validateBenchmarkPath(verification.path, workspace);
                    if (!existsSync(fullPath)) {
                        return {
                            verification,
                            passed: false,
                            error: `File not found: ${verification.path}`,
                        };
                    }
                    const actual = readFileSync(fullPath, "utf-8").trim();
                    const expected = verification.content.trim();
                    if (actual !== expected) {
                        return {
                            verification,
                            passed: false,
                            error: `File ${verification.path} content mismatch.\nExpected:\n${expected}\n\nActual:\n${actual}`,
                        };
                    }
                    return { verification, passed: true };
                }
                catch (e) {
                    return {
                        verification,
                        passed: false,
                        error: `File equals check failed: ${e instanceof Error ? e.message : String(e)}`,
                    };
                }
            }
            default:
                return {
                    verification,
                    passed: false,
                    error: `Unknown verification type`,
                };
        }
    }
    catch (e) {
        return {
            verification,
            passed: false,
            error: e instanceof Error ? e.message : String(e),
        };
    }
}
function calculateAggregateMetrics(results) {
    const totalDuration = results.reduce((sum, r) => sum + r.metrics.total_duration_ms, 0);
    const totalToolCalls = results.reduce((sum, r) => sum + r.metrics.total_tool_calls, 0);
    const totalToolSuccesses = results.reduce((sum, r) => sum + r.metrics.total_tool_calls * r.metrics.tool_success_rate, 0);
    const avgContext = results.length > 0
        ? results.reduce((sum, r) => sum + (r.metrics.total_context_used / r.metrics.context_limit) * 100, 0) / results.length
        : 0;
    return {
        total_duration_ms: totalDuration,
        avg_duration_ms: results.length > 0 ? totalDuration / results.length : 0,
        total_tool_calls: totalToolCalls,
        avg_tool_calls_per_task: results.length > 0 ? totalToolCalls / results.length : 0,
        overall_tool_success_rate: totalToolCalls > 0 ? totalToolSuccesses / totalToolCalls : 1,
        avg_context_percent: avgContext,
    };
}
function formatDuration(ms) {
    if (ms < 1000)
        return `${ms}ms`;
    if (ms < 60000)
        return `${(ms / 1000).toFixed(1)}s`;
    return `${(ms / 60000).toFixed(1)}m`;
}
function printSummary(report) {
    const { aggregate_metrics: agg } = report;
    log("");
    log(`${COLORS.bold}══════════════════════════════════════════${COLORS.reset}`);
    log(`${COLORS.bold}           BENCHMARK SUMMARY              ${COLORS.reset}`);
    log(`${COLORS.bold}══════════════════════════════════════════${COLORS.reset}`);
    log("");
    log(`  Model:          ${COLORS.cyan}${report.model}${COLORS.reset}`);
    log(`  Tasks:          ${report.total_tasks}`);
    log(`  Passed:         ${COLORS.green}${report.passed_tasks}${COLORS.reset}`);
    log(`  Failed:         ${report.failed_tasks > 0 ? COLORS.red : ""}${report.failed_tasks}${COLORS.reset}`);
    log(`  Pass Rate:      ${formatPercent(report.pass_rate)}`);
    log("");
    log(`${COLORS.bold}  Metrics${COLORS.reset}`);
    log(`  ───────────────────────────────────────`);
    log(`  Total Duration: ${formatDuration(agg.total_duration_ms)}`);
    log(`  Avg Duration:   ${formatDuration(agg.avg_duration_ms)}`);
    log(`  Tool Calls:     ${agg.total_tool_calls} (${agg.avg_tool_calls_per_task.toFixed(1)}/task)`);
    log(`  Tool Success:   ${formatPercent(agg.overall_tool_success_rate)}`);
    log(`  Avg Context:    ${agg.avg_context_percent.toFixed(1)}%`);
    log("");
    // Show failed tasks
    const failed = report.tasks.filter((t) => !t.passed);
    if (failed.length > 0) {
        log(`${COLORS.bold}  Failed Tasks${COLORS.reset}`);
        log(`  ───────────────────────────────────────`);
        for (const task of failed) {
            log(`  ${COLORS.red}✗${COLORS.reset} ${task.id}`);
            if (task.error) {
                log(`    ${COLORS.dim}Error: ${task.error}${COLORS.reset}`);
            }
            for (const v of task.verification_results.filter((r) => !r.passed)) {
                log(`    ${COLORS.dim}Verification failed: ${v.error}${COLORS.reset}`);
            }
        }
        log("");
    }
}
function formatPercent(ratio) {
    const pct = (ratio * 100).toFixed(1);
    if (ratio >= 0.9)
        return `${COLORS.green}${pct}%${COLORS.reset}`;
    if (ratio >= 0.5)
        return `${COLORS.yellow}${pct}%${COLORS.reset}`;
    return `${COLORS.red}${pct}%${COLORS.reset}`;
}
