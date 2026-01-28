/**
 * Repo Context Map (Phase 3.1)
 * Builds a lightweight summary of the repository structure on session start.
 */
import { join, basename, relative } from "path";
import { existsSync, readFileSync, readdirSync, statSync } from "fs";
const ROOT_FILE_PATTERNS = [
    "package.json",
    "tsconfig.json",
    "tsconfig.base.json",
    "README.md",
    "AGENTS.md",
    ".gitignore",
    "Cargo.toml",
    "go.mod",
    "pyproject.toml",
    "requirements.txt",
    "Makefile",
    "Dockerfile",
    "docker-compose.yml",
    ".env.example",
];
const IGNORE_DIRS = new Set([
    "node_modules",
    ".git",
    ".next",
    ".nuxt",
    "dist",
    "build",
    "out",
    "target",
    ".cache",
    "coverage",
    "__pycache__",
    ".venv",
    "venv",
]);
const ENTRY_PATTERNS = [
    "src/index.ts",
    "src/index.tsx",
    "src/index.js",
    "src/main.ts",
    "src/main.tsx",
    "src/main.js",
    "index.ts",
    "index.js",
    "main.ts",
    "main.go",
    "main.py",
    "app.ts",
    "app.js",
    "server.ts",
    "server.js",
];
/**
 * Detect package manager from lockfiles
 */
function detectPackageManager(workspace) {
    if (existsSync(join(workspace, "bun.lock")) || existsSync(join(workspace, "bun.lockb"))) {
        return "bun";
    }
    if (existsSync(join(workspace, "pnpm-lock.yaml"))) {
        return "pnpm";
    }
    if (existsSync(join(workspace, "yarn.lock"))) {
        return "yarn";
    }
    if (existsSync(join(workspace, "package-lock.json"))) {
        return "npm";
    }
    return "unknown";
}
/**
 * Detect primary language from file extensions
 */
function detectPrimaryLanguage(workspace) {
    const counts = {};
    function scan(dir, depth = 0) {
        if (depth > 3)
            return; // Limit depth
        try {
            const entries = readdirSync(dir);
            for (const entry of entries) {
                if (IGNORE_DIRS.has(entry))
                    continue;
                const fullPath = join(dir, entry);
                try {
                    const stat = statSync(fullPath);
                    if (stat.isDirectory()) {
                        scan(fullPath, depth + 1);
                    }
                    else {
                        const ext = entry.split(".").pop()?.toLowerCase();
                        if (ext)
                            counts[ext] = (counts[ext] || 0) + 1;
                    }
                }
                catch {
                    // ignore
                }
            }
        }
        catch {
            // ignore
        }
    }
    scan(workspace);
    // Map extensions to languages
    const langMap = {
        ts: "TypeScript",
        tsx: "TypeScript",
        js: "JavaScript",
        jsx: "JavaScript",
        py: "Python",
        go: "Go",
        rs: "Rust",
        java: "Java",
        rb: "Ruby",
        php: "PHP",
        cs: "C#",
        cpp: "C++",
        c: "C",
        swift: "Swift",
        kt: "Kotlin",
    };
    let maxCount = 0;
    let primary = "Unknown";
    for (const [ext, count] of Object.entries(counts)) {
        if (langMap[ext] && count > maxCount) {
            maxCount = count;
            primary = langMap[ext];
        }
    }
    return primary;
}
/**
 * Extract commands from package.json scripts
 */
function extractScriptCommands(workspace, pm) {
    const result = { build: [], test: [], typecheck: [], lint: [] };
    const pkgPath = join(workspace, "package.json");
    if (!existsSync(pkgPath))
        return result;
    try {
        const pkg = JSON.parse(readFileSync(pkgPath, "utf-8"));
        const scripts = pkg.scripts || {};
        const prefix = pm === "unknown" ? "npm run" : `${pm} run`;
        for (const [name, _cmd] of Object.entries(scripts)) {
            const cmd = `${prefix} ${name}`;
            if (name === "build" || name.startsWith("build:")) {
                result.build.push(cmd);
            }
            if (name === "test" || name.startsWith("test:")) {
                result.test.push(cmd);
            }
            if (name === "typecheck" || name === "type-check" || name === "tsc" || name === "check") {
                result.typecheck.push(cmd);
            }
            if (name === "lint" || name.startsWith("lint:") || name === "eslint") {
                result.lint.push(cmd);
            }
        }
    }
    catch {
        // ignore
    }
    return result;
}
/**
 * Build a condensed directory tree
 */
function buildTreeStructure(workspace, maxDepth = 3) {
    const lines = [];
    function scan(dir, prefix = "", depth = 0) {
        if (depth > maxDepth)
            return;
        try {
            const entries = readdirSync(dir).filter((e) => !IGNORE_DIRS.has(e));
            entries.sort((a, b) => {
                const aIsDir = statSync(join(dir, a)).isDirectory();
                const bIsDir = statSync(join(dir, b)).isDirectory();
                if (aIsDir && !bIsDir)
                    return -1;
                if (!aIsDir && bIsDir)
                    return 1;
                return a.localeCompare(b);
            });
            for (let i = 0; i < entries.length; i++) {
                const entry = entries[i];
                const isLast = i === entries.length - 1;
                const fullPath = join(dir, entry);
                try {
                    const stat = statSync(fullPath);
                    const connector = isLast ? "└── " : "├── ";
                    const newPrefix = prefix + (isLast ? "    " : "│   ");
                    if (stat.isDirectory()) {
                        lines.push(`${prefix}${connector}${entry}/`);
                        scan(fullPath, newPrefix, depth + 1);
                    }
                    else {
                        lines.push(`${prefix}${connector}${entry}`);
                    }
                }
                catch {
                    // ignore
                }
            }
        }
        catch {
            // ignore
        }
    }
    lines.push(basename(workspace) + "/");
    scan(workspace);
    return lines.join("\n");
}
/**
 * Find entry point files
 */
function findEntryPoints(workspace) {
    const found = [];
    for (const pattern of ENTRY_PATTERNS) {
        const fullPath = join(workspace, pattern);
        if (existsSync(fullPath)) {
            found.push(pattern);
        }
    }
    return found;
}
/**
 * Find root configuration files
 */
function findRootFiles(workspace) {
    const found = [];
    for (const file of ROOT_FILE_PATTERNS) {
        if (existsSync(join(workspace, file))) {
            found.push(file);
        }
    }
    return found;
}
/**
 * Get recently modified files
 */
function getRecentlyModified(workspace, limit = 10) {
    const files = [];
    function scan(dir, depth = 0) {
        if (depth > 4)
            return;
        try {
            const entries = readdirSync(dir);
            for (const entry of entries) {
                if (IGNORE_DIRS.has(entry))
                    continue;
                const fullPath = join(dir, entry);
                try {
                    const stat = statSync(fullPath);
                    if (stat.isDirectory()) {
                        scan(fullPath, depth + 1);
                    }
                    else {
                        const ext = entry.split(".").pop()?.toLowerCase();
                        if (["ts", "tsx", "js", "jsx", "py", "go", "rs", "java", "rb", "md"].includes(ext || "")) {
                            files.push({ path: relative(workspace, fullPath), mtime: stat.mtimeMs });
                        }
                    }
                }
                catch {
                    // ignore
                }
            }
        }
        catch {
            // ignore
        }
    }
    scan(workspace);
    files.sort((a, b) => b.mtime - a.mtime);
    return files.slice(0, limit).map((f) => f.path);
}
/**
 * Build a repo context map for the given workspace.
 */
export async function buildRepoMap(workspace) {
    const packageManager = detectPackageManager(workspace);
    const primaryLanguage = detectPrimaryLanguage(workspace);
    const commands = extractScriptCommands(workspace, packageManager);
    return {
        rootFiles: findRootFiles(workspace),
        structure: buildTreeStructure(workspace),
        entryPoints: findEntryPoints(workspace),
        buildCommands: commands.build,
        testCommands: commands.test,
        typecheckCommands: commands.typecheck,
        lintCommands: commands.lint,
        recentlyModified: getRecentlyModified(workspace),
        packageManager,
        primaryLanguage,
    };
}
/**
 * Format repo map as context for system prompt.
 */
export function formatRepoMapContext(map) {
    const sections = [];
    sections.push("# Repository Context\n");
    sections.push(`**Package Manager:** ${map.packageManager}`);
    sections.push(`**Primary Language:** ${map.primaryLanguage}`);
    if (map.rootFiles.length > 0) {
        sections.push(`\n**Root Files:** ${map.rootFiles.join(", ")}`);
    }
    if (map.entryPoints.length > 0) {
        sections.push(`\n**Entry Points:** ${map.entryPoints.join(", ")}`);
    }
    if (map.typecheckCommands.length > 0) {
        sections.push(`\n**Typecheck:** \`${map.typecheckCommands[0]}\``);
    }
    if (map.testCommands.length > 0) {
        sections.push(`\n**Test:** \`${map.testCommands[0]}\``);
    }
    if (map.lintCommands.length > 0) {
        sections.push(`\n**Lint:** \`${map.lintCommands[0]}\``);
    }
    if (map.recentlyModified.length > 0) {
        sections.push(`\n**Recently Modified:**`);
        for (const file of map.recentlyModified.slice(0, 5)) {
            sections.push(`- ${file}`);
        }
    }
    sections.push(`\n**Structure:**\n\`\`\`\n${map.structure}\n\`\`\``);
    return sections.join("\n");
}
