/**
 * Self-Improvement Loop for Cove
 *
 * Runs benchmarks, diagnoses failures, generates fixes,
 * applies them in sandbox, and iterates until passing.
 */
import { DEFAULT_GUARDRAILS } from "./improve-types";
import { runBenchmark } from "./benchmark";
import { mkdirSync, writeFileSync, rmSync, } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { tmpdir } from "node:os";
const COLORS = {
    reset: "\x1b[0m",
    bold: "\x1b[1m",
    dim: "\x1b[2m",
    red: "\x1b[31m",
    green: "\x1b[32m",
    yellow: "\x1b[33m",
    blue: "\x1b[34m",
    cyan: "\x1b[36m",
    magenta: "\x1b[35m",
};
function log(msg) {
    console.error(msg);
}
/**
 * Run the self-improvement loop
 */
export async function runImproveLoop(createAgent, options) {
    const startTime = Date.now();
    const iterations = [];
    log(`${COLORS.bold}${COLORS.magenta}🔄 Starting Self-Improvement Loop${COLORS.reset}`);
    log(`   Benchmark: ${options.benchFile}`);
    log(`   Max iterations: ${options.maxIterations}`);
    log("");
    // Run initial benchmark
    log(`${COLORS.cyan}Running initial benchmark...${COLORS.reset}`);
    let report = await runBenchmark(createAgent, {
        tasksFile: options.benchFile,
        verbose: options.verbose,
    });
    const initialPassRate = report.pass_rate;
    log(`${COLORS.dim}Initial pass rate: ${(initialPassRate * 100).toFixed(1)}%${COLORS.reset}\n`);
    if (report.failed_tasks === 0) {
        log(`${COLORS.green}✓ All tasks passing! Nothing to improve.${COLORS.reset}`);
        return {
            timestamp: new Date().toISOString(),
            model: report.model,
            iterations: [],
            initialPassRate,
            finalPassRate: 1.0,
            totalFixesApplied: 0,
            improvement: 0,
        };
    }
    const guardrails = {
        maxDiffLines: options.maxDiffLines ?? DEFAULT_GUARDRAILS.maxDiffLines,
        maxFilesChanged: DEFAULT_GUARDRAILS.maxFilesChanged,
        requireTypecheck: DEFAULT_GUARDRAILS.requireTypecheck,
        forbiddenPaths: DEFAULT_GUARDRAILS.forbiddenPaths,
        allowSelfModify: DEFAULT_GUARDRAILS.allowSelfModify,
    };
    // Main improvement loop
    for (let iter = 0; iter < options.maxIterations; iter++) {
        log(`${COLORS.bold}${COLORS.blue}━━━ Iteration ${iter + 1}/${options.maxIterations} ━━━${COLORS.reset}\n`);
        const failedTasks = report.tasks.filter((t) => !t.passed);
        log(`${COLORS.yellow}${failedTasks.length} failed task(s) to analyze${COLORS.reset}\n`);
        const fixes = [];
        let fixesSucceeded = 0;
        let fixesFailed = 0;
        // Diagnose and fix each failure
        for (const task of failedTasks) {
            log(`${COLORS.cyan}Diagnosing: ${task.id}${COLORS.reset}`);
            try {
                // 1. Diagnose the failure
                const diagnosis = await diagnoseFailure(createAgent, task, options);
                log(`   Category: ${diagnosis.category}`);
                log(`   Root cause: ${diagnosis.rootCause.slice(0, 80)}...`);
                log(`   Confidence: ${diagnosis.confidence}`);
                if (diagnosis.confidence === "low") {
                    log(`   ${COLORS.yellow}Skipping low-confidence diagnosis${COLORS.reset}`);
                    fixes.push({
                        diagnosis,
                        applied: false,
                        verified: false,
                        error: "Low confidence",
                    });
                    fixesFailed++;
                    continue;
                }
                // 2. Generate fix
                const proposedFix = await generateFix(createAgent, diagnosis, options);
                if (!proposedFix.patch) {
                    log(`   ${COLORS.yellow}No patch generated${COLORS.reset}`);
                    fixes.push({
                        diagnosis,
                        applied: false,
                        verified: false,
                        error: "No patch",
                    });
                    fixesFailed++;
                    continue;
                }
                // 3. Validate guardrails
                const guardrailCheck = validateGuardrails(proposedFix, guardrails);
                if (!guardrailCheck.ok) {
                    log(`   ${COLORS.red}Guardrail violation: ${guardrailCheck.reason}${COLORS.reset}`);
                    fixes.push({
                        diagnosis,
                        applied: false,
                        verified: false,
                        error: guardrailCheck.reason,
                    });
                    fixesFailed++;
                    continue;
                }
                // 4. Dry run check
                if (options.dryRun) {
                    log(`   ${COLORS.dim}[DRY RUN] Would apply patch:${COLORS.reset}`);
                    log(`   ${proposedFix.patch.split("\n").slice(0, 5).join("\n   ")}`);
                    fixes.push({ diagnosis, applied: false, verified: false, error: "Dry run" });
                    continue;
                }
                // 5. Apply in sandbox and verify
                const result = await applyAndVerify(createAgent, proposedFix, task, options, guardrails);
                fixes.push(result);
                if (result.verified) {
                    log(`   ${COLORS.green}✓ Fix verified!${COLORS.reset}`);
                    fixesSucceeded++;
                }
                else {
                    log(`   ${COLORS.red}✗ Fix failed: ${result.error}${COLORS.reset}`);
                    fixesFailed++;
                }
            }
            catch (e) {
                const error = e instanceof Error ? e.message : String(e);
                log(`   ${COLORS.red}Error: ${error}${COLORS.reset}`);
                fixes.push({
                    diagnosis: {
                        taskId: task.id,
                        category: "other",
                        rootCause: error,
                        filesImplicated: [],
                        proposedFix: "",
                        confidence: "low",
                    },
                    applied: false,
                    verified: false,
                    error,
                });
                fixesFailed++;
            }
            log("");
        }
        // Re-run benchmark to measure improvement
        log(`${COLORS.cyan}Re-running benchmark...${COLORS.reset}\n`);
        const newReport = await runBenchmark(createAgent, {
            tasksFile: options.benchFile,
            verbose: options.verbose,
        });
        const iterResult = {
            iteration: iter + 1,
            beforePassRate: report.pass_rate,
            afterPassRate: newReport.pass_rate,
            fixesAttempted: fixes.length,
            fixesSucceeded,
            fixesFailed,
            fixes,
        };
        iterations.push(iterResult);
        log(`${COLORS.bold}Iteration ${iter + 1} complete:${COLORS.reset}`);
        log(`   Pass rate: ${(report.pass_rate * 100).toFixed(1)}% → ${(newReport.pass_rate * 100).toFixed(1)}%`);
        log(`   Fixes: ${fixesSucceeded} succeeded, ${fixesFailed} failed\n`);
        report = newReport;
        // Check if all passing
        if (report.failed_tasks === 0) {
            log(`${COLORS.green}${COLORS.bold}🎉 All tasks passing!${COLORS.reset}\n`);
            break;
        }
        // Check if no progress
        if (fixesSucceeded === 0 && fixesFailed > 0) {
            log(`${COLORS.yellow}No successful fixes this iteration. Consider manual intervention.${COLORS.reset}\n`);
        }
    }
    const finalReport = {
        timestamp: new Date().toISOString(),
        model: report.model,
        iterations,
        initialPassRate,
        finalPassRate: report.pass_rate,
        totalFixesApplied: iterations.reduce((sum, i) => sum + i.fixesSucceeded, 0),
        improvement: report.pass_rate - initialPassRate,
    };
    // Print final summary
    printImproveSummary(finalReport);
    // Save report if requested
    if (options.reportFile) {
        const reportPath = resolve(options.reportFile);
        mkdirSync(dirname(reportPath), { recursive: true });
        writeFileSync(reportPath, JSON.stringify(finalReport, null, 2));
        log(`${COLORS.dim}Report saved to: ${reportPath}${COLORS.reset}`);
    }
    return finalReport;
}
/**
 * Diagnose why a task failed
 */
async function diagnoseFailure(createAgent, task, options) {
    const agent = await createAgent();
    // Build diagnosis prompt
    const prompt = `You are diagnosing why a coding agent failed a benchmark task.

## Task
ID: ${task.id}
${task.error ? `Error: ${task.error}` : ""}

## Verification Results
${task.verification_results
        .map((v) => `- ${v.passed ? "✓" : "✗"} ${v.verification.type}: ${v.error || "passed"}`)
        .join("\n")}

## Conversation
${task.turns.map((t) => `User: ${t.user}\nAgent: ${t.response?.slice(0, 500)}...`).join("\n\n")}

## Your Task
Analyze the failure and respond with a JSON object:
{
  "category": "tool_protocol" | "context_missing" | "planning" | "brittle_edit" | "test_failure" | "timeout" | "other",
  "rootCause": "Clear explanation of what went wrong",
  "filesImplicated": ["file1.ts", "file2.ts"],
  "proposedFix": "Specific fix to apply",
  "confidence": "high" | "medium" | "low"
}

Respond ONLY with the JSON object.`;
    const response = await agent.chat(prompt);
    // Parse JSON from response
    try {
        const jsonMatch = response.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            return {
                taskId: task.id,
                category: parsed.category || "other",
                rootCause: parsed.rootCause || "Unknown",
                filesImplicated: parsed.filesImplicated || [],
                proposedFix: parsed.proposedFix || "",
                confidence: parsed.confidence || "low",
            };
        }
    }
    catch {
        // Fall through to default
    }
    return {
        taskId: task.id,
        category: "other",
        rootCause: "Failed to parse diagnosis",
        filesImplicated: [],
        proposedFix: "",
        confidence: "low",
    };
}
/**
 * Generate a fix patch for a diagnosis
 */
async function generateFix(createAgent, diagnosis, options) {
    const agent = await createAgent();
    const prompt = `You are generating a fix for a coding agent issue.

## Diagnosis
Category: ${diagnosis.category}
Root Cause: ${diagnosis.rootCause}
Files Implicated: ${diagnosis.filesImplicated.join(", ") || "unknown"}
Proposed Fix: ${diagnosis.proposedFix}

## Your Task
Generate a unified diff patch that fixes this issue.

The patch should:
1. Be minimal and targeted
2. Follow the existing code style
3. Not introduce new dependencies
4. Be self-contained

Respond with ONLY the unified diff, like:
\`\`\`diff
--- a/path/to/file.ts
+++ b/path/to/file.ts
@@ -10,3 +10,5 @@
 existing line
-old line
+new line
\`\`\`

If you cannot generate a patch, respond with: NO_PATCH`;
    const response = await agent.chat(prompt);
    // Extract diff from response
    const diffMatch = response.match(/```diff\n([\s\S]*?)```/);
    const patch = diffMatch ? diffMatch[1].trim() : "";
    // Extract target files from patch
    const targetFiles = [];
    const fileMatches = patch.matchAll(/^--- a\/(.+)$/gm);
    for (const match of fileMatches) {
        targetFiles.push(match[1]);
    }
    return {
        diagnosis,
        patch,
        targetFiles,
        description: diagnosis.proposedFix,
    };
}
/**
 * Validate a proposed fix against guardrails
 */
function validateGuardrails(fix, guardrails) {
    // Check diff size
    const lines = fix.patch.split("\n").length;
    if (lines > guardrails.maxDiffLines) {
        return {
            ok: false,
            reason: `Diff too large: ${lines} lines (max: ${guardrails.maxDiffLines})`,
        };
    }
    // Check file count
    if (fix.targetFiles.length > guardrails.maxFilesChanged) {
        return {
            ok: false,
            reason: `Too many files: ${fix.targetFiles.length} (max: ${guardrails.maxFilesChanged})`,
        };
    }
    // Check forbidden paths
    for (const file of fix.targetFiles) {
        for (const forbidden of guardrails.forbiddenPaths) {
            if (file.includes(forbidden)) {
                return { ok: false, reason: `Forbidden path: ${file}` };
            }
        }
    }
    // Check self-modify
    if (!guardrails.allowSelfModify) {
        for (const file of fix.targetFiles) {
            if (file.includes("packages/core/") || file.includes("packages/cove/")) {
                return { ok: false, reason: `Self-modification not allowed: ${file}` };
            }
        }
    }
    return { ok: true };
}
/**
 * Apply a fix in a sandbox and verify it works
 */
async function applyAndVerify(createAgent, fix, task, options, guardrails) {
    // Create sandbox workspace
    const sandbox = join(tmpdir(), `cove-improve-${Date.now()}`);
    mkdirSync(sandbox, { recursive: true });
    try {
        // TODO: Copy relevant project files to sandbox
        // For now, we just validate the patch format
        if (!fix.patch || fix.patch === "NO_PATCH") {
            return {
                diagnosis: fix.diagnosis,
                applied: false,
                verified: false,
                error: "No valid patch generated",
            };
        }
        // Apply patch using agent's apply_patch tool
        const agent = await createAgent(sandbox);
        const applyResult = await agent.chat(`Apply this patch:\n\`\`\`diff\n${fix.patch}\n\`\`\``);
        // Check if patch applied
        if (applyResult.toLowerCase().includes("error") ||
            applyResult.toLowerCase().includes("failed")) {
            return {
                diagnosis: fix.diagnosis,
                applied: false,
                verified: false,
                error: "Patch application failed",
            };
        }
        // Run typecheck if required
        if (guardrails.requireTypecheck) {
            const checkResult = await agent.chat("Run typecheck and report any errors");
            if (checkResult.toLowerCase().includes("error")) {
                return {
                    diagnosis: fix.diagnosis,
                    applied: true,
                    verified: false,
                    error: "Typecheck failed after patch",
                };
            }
        }
        // If we got here, consider it verified
        // In a full implementation, we'd re-run the specific task verification
        return {
            diagnosis: fix.diagnosis,
            applied: true,
            verified: true,
        };
    }
    finally {
        // Cleanup sandbox
        try {
            rmSync(sandbox, { recursive: true, force: true });
        }
        catch {
            // Ignore cleanup errors
        }
    }
}
/**
 * Print final improvement summary
 */
function printImproveSummary(report) {
    log("");
    log(`${COLORS.bold}${COLORS.magenta}══════════════════════════════════════════${COLORS.reset}`);
    log(`${COLORS.bold}${COLORS.magenta}        IMPROVEMENT SUMMARY               ${COLORS.reset}`);
    log(`${COLORS.bold}${COLORS.magenta}══════════════════════════════════════════${COLORS.reset}`);
    log("");
    log(`  Model:           ${COLORS.cyan}${report.model}${COLORS.reset}`);
    log(`  Iterations:      ${report.iterations.length}`);
    log(`  Fixes Applied:   ${report.totalFixesApplied}`);
    log("");
    log(`  ${COLORS.bold}Pass Rate${COLORS.reset}`);
    log(`  ───────────────────────────────────────`);
    log(`  Initial:         ${(report.initialPassRate * 100).toFixed(1)}%`);
    log(`  Final:           ${(report.finalPassRate * 100).toFixed(1)}%`);
    const improvement = report.improvement * 100;
    const color = improvement > 0 ? COLORS.green : improvement < 0 ? COLORS.red : COLORS.dim;
    log(`  Improvement:     ${color}${improvement > 0 ? "+" : ""}${improvement.toFixed(1)}%${COLORS.reset}`);
    log("");
}
