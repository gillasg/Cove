#!/usr/bin/env bun
import { loadEnv, getConfigDir } from "./env";
// Load env FIRST before anything else
loadEnv();
import { spawnSync } from "child_process";
const PACKAGE_NAME = "cove-ai";
const CURRENT_VERSION = "0.0.0";
// Handle --version early before anything else
if (process.argv.includes("--version") || process.argv.includes("-v")) {
    console.log(`cove ${CURRENT_VERSION}`);
    process.exit(0);
}
async function checkForUpdates() {
    // Skip if just updated or explicitly disabled
    if (process.env.COVE_SKIP_UPDATE)
        return;
    // When running from source (local monorepo), avoid self-updating.
    if (CURRENT_VERSION === "0.0.0")
        return;
    try {
        const res = await fetch(`https://registry.npmjs.org/${PACKAGE_NAME}/latest`, {
            signal: AbortSignal.timeout(3000),
        });
        if (!res.ok)
            return;
        const data = await res.json();
        const latest = data.version;
        if (latest && latest !== CURRENT_VERSION) {
            console.log(`\x1b[36m⬆ Updating cove ${CURRENT_VERSION} → ${latest}...\x1b[0m`);
            // Use explicit version + force + no-cache to bypass bun's cache
            const result = spawnSync("bun", ["add", "-g", `${PACKAGE_NAME}@${latest}`, "--force", "--no-cache"], {
                stdio: "inherit",
                timeout: 60000,
            });
            if (result.status === 0) {
                // Verify the update actually worked by checking installed version
                const verify = spawnSync("bun", ["pm", "ls", "-g"], { encoding: "utf-8" });
                const installedMatch = verify.stdout?.match(/cove-ai@(\d+\.\d+\.\d+)/);
                const installedVersion = installedMatch?.[1];
                if (installedVersion === latest) {
                    console.log(`\x1b[32m✓ Updated to ${latest}. Restarting...\x1b[0m\n`);
                    const restart = spawnSync("bun", [process.argv[1], ...process.argv.slice(2)], {
                        stdio: "inherit",
                        env: { ...process.env, COVE_SKIP_UPDATE: "1" },
                    });
                    process.exit(restart.status ?? 0);
                }
                else {
                    console.log(`\x1b[33m⚠ Update may have failed (got ${installedVersion}). Try: bun pm cache rm && bun add -g cove-ai@${latest}\x1b[0m\n`);
                }
            }
        }
    }
    catch {
        // Silent fail - don't block startup if update check fails
    }
}
import { Agent, setSessionConfig, discoverAgentsMd, buildAgentsContext, discoverSkills, formatSkillsForPrompt } from "@cove/core";
import { getDefaultTools, loadVariant } from "./config";
import { runJsonMode } from "./json-mode";
import { runBenchmark } from "./benchmark";
import { runImproveLoop } from "./improve";
// Configure session storage
setSessionConfig({ getConfigDir });
function parseArgs() {
    const args = process.argv.slice(2);
    const result = {
        jsonMode: false,
        finalOnly: false,
        benchMode: false,
        benchVerbose: false,
        improveMode: false,
        improveDryRun: false,
        improveVerbose: false,
    };
    for (let i = 0; i < args.length; i++) {
        const arg = args[i];
        if (arg === "bench") {
            result.benchMode = true;
            // Next arg should be tasks file
            const next = args[i + 1];
            if (next && !next.startsWith("--")) {
                result.benchTasksFile = next;
                i++;
            }
        }
        else if (arg === "improve") {
            result.improveMode = true;
            // Next arg should be tasks file
            const next = args[i + 1];
            if (next && !next.startsWith("--")) {
                result.improveTasksFile = next;
                i++;
            }
        }
        else if (arg === "--max-iters") {
            const next = args[i + 1];
            if (next && !next.startsWith("--")) {
                result.improveMaxIters = parseInt(next, 10);
                i++;
            }
        }
        else if (arg === "--dry-run") {
            result.improveDryRun = true;
        }
        else if (arg === "--json") {
            result.jsonMode = true;
            // Check if next arg is inline JSON (not another flag)
            const next = args[i + 1];
            if (next && !next.startsWith("--")) {
                result.inlineJson = next;
                i++;
            }
        }
        else if (arg === "--final-only") {
            result.finalOnly = true;
        }
        else if (arg === "--workspace") {
            const next = args[i + 1];
            if (next && !next.startsWith("--")) {
                result.workspace = next;
                i++;
            }
        }
        else if (arg === "--report") {
            const next = args[i + 1];
            if (next && !next.startsWith("--")) {
                result.benchReportFile = next;
                result.improveReportFile = next;
                i++;
            }
        }
        else if (arg === "--verbose" || arg === "-v") {
            result.benchVerbose = true;
            result.improveVerbose = true;
        }
        else if (arg === "--model") {
            const next = args[i + 1];
            if (next && !next.startsWith("--")) {
                result.benchModel = next;
                i++;
            }
        }
        else if (arg === "--repeat") {
            const next = args[i + 1];
            if (next && !next.startsWith("--")) {
                result.benchRepeat = parseInt(next, 10);
                i++;
            }
        }
    }
    return result;
}
async function createAgent(workspace) {
    const cwd = workspace ?? process.cwd();
    const variant = loadVariant();
    const agentsMdFiles = await discoverAgentsMd(cwd);
    const agentsContext = buildAgentsContext(agentsMdFiles);
    const skills = await discoverSkills(cwd);
    const skillsContext = formatSkillsForPrompt(skills);
    let prompt = variant.prompt;
    if (agentsContext)
        prompt += `\n\n${agentsContext}`;
    if (skillsContext)
        prompt += `\n\n${skillsContext}`;
    const osInfo = process.platform === "win32"
        ? "\n\nYou are on Windows. Use PowerShell syntax for shell commands (e.g., `Get-ChildItem` instead of `ls`, `Select-String` instead of `grep`)."
        : "\n\nYou are on Linux/macOS. Use bash syntax for shell commands.";
    prompt += osInfo;
    // Import SUBAGENT_PROMPT dynamically to avoid circular imports
    const { SUBAGENT_PROMPT } = await import("./config");
    return new Agent(getDefaultTools(), prompt, { workspace, subagentPrompt: SUBAGENT_PROMPT });
}
async function main() {
    await checkForUpdates();
    const args = parseArgs();
    if (args.benchMode) {
        if (!args.benchTasksFile) {
            console.error("Usage: cove bench <tasks.json> [--report <report.json>] [--model <model>] [--verbose] [--repeat <n>]");
            process.exit(1);
        }
        const options = {
            tasksFile: args.benchTasksFile,
            reportFile: args.benchReportFile,
            model: args.benchModel,
            verbose: args.benchVerbose,
            repeat: args.benchRepeat,
        };
        const report = await runBenchmark(createAgent, options);
        process.exit(report.failed_tasks > 0 ? 1 : 0);
    }
    if (args.improveMode) {
        if (!args.improveTasksFile) {
            console.error("Usage: cove improve <tasks.json> [--max-iters <n>] [--report <file>] [--dry-run] [--verbose]");
            process.exit(1);
        }
        const options = {
            benchFile: args.improveTasksFile,
            maxIterations: args.improveMaxIters ?? 3,
            reportFile: args.improveReportFile,
            dryRun: args.improveDryRun,
            verbose: args.improveVerbose,
        };
        const result = await runImproveLoop(createAgent, options);
        process.exit(result.improvement >= 0 ? 0 : 1);
    }
    if (args.jsonMode) {
        const agent = await createAgent(args.workspace);
        const options = {
            finalOnly: args.finalOnly,
            workspace: args.workspace,
            inlineJson: args.inlineJson,
        };
        await runJsonMode(agent, options);
        return;
    }
    // Default: TUI mode
    const agent = await createAgent();
    async function handleClear() {
        return createAgent();
    }
    try {
        const { runTUI } = await import("@cove/tui");
        runTUI(agent, { onClear: handleClear });
    }
    catch {
        console.error("TUI unavailable. Run with --json.");
        process.exit(1);
    }
}
main();
