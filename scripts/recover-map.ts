import { readdirSync, readFileSync } from "fs";
import { basename, join, posix } from "path";

type Candidate = {
  hash: string;
  score: number;
  reasons: string[];
};

function readLines(filePath: string): string[] {
  return readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.length > 0);
}

function normalizeTargetPath(p: string): string {
  // Targets are workspace-relative, use posix separators.
  return p.split("\\").join("/");
}

function stripExt(name: string): string {
  return name.replace(/\.[^.]+$/, "");
}

function looksLikeHugeArtifact(text: string): boolean {
  const len = text.length;
  if (len > 2_000_000) return true;
  // Lockfile-ish: huge JSON arrays/objects without typical TS/JS keywords.
  const first = text.slice(0, 4000);
  if (len > 200_000 && (first.includes("\"packages\"") || first.includes("\"lockfileVersion\""))) return true;
  // Next.js build outputs.
  if (text.includes("/.next/") || text.includes("\\.next\\")) return true;
  // tsbuildinfo / compiler metadata dumps.
  const trimmed = text.trimStart();
  if (trimmed.startsWith('{') && trimmed.includes('"fileNames"') && trimmed.includes('"options"')) return true;
  return false;
}

function isNextJsBlob(text: string): boolean {
  return text.includes("next/server") || text.includes('import type { NextConfig }');
}

function isProbablyTextSource(text: string): boolean {
  // Filter out TypeScript build info and other JSON artifacts.
  const trimmed = text.trimStart();
  if (trimmed.startsWith('{') && trimmed.includes('"fileNames"') && trimmed.includes('"options"')) return false;
  if (trimmed.startsWith('"use strict"') && text.includes('__toCommonJS') && text.includes('module.exports')) return false;
  // Good heuristic: contains TS/JS keywords.
  return /\b(export|import|interface|type|class|function|const|let|enum)\b/.test(text);
}

function getBasenameHints(target: string): string[] {
  const base = basename(target);
  const noExt = stripExt(base);
  const hints: string[] = [];

  // PascalCase hint (CommandHistory.ts => CommandHistory).
  if (/^[A-Z]/.test(noExt)) hints.push(noExt);

  // kebab/snake to camel-ish: shell-manager => shellManager.
  if (noExt.includes("-") || noExt.includes("_")) {
    const parts = noExt.split(/[-_]/g).filter(Boolean);
    if (parts.length > 1) {
      const camel = parts[0] + parts.slice(1).map((p) => p[0]?.toUpperCase() + p.slice(1)).join("");
      hints.push(camel);
      const pascal = parts.map((p) => p[0]?.toUpperCase() + p.slice(1)).join("");
      hints.push(pascal);
    }
  }

  // index/config/common basename hints.
  if (["index", "config", "types", "constants", "utils"].includes(noExt)) hints.push(noExt);

  return [...new Set(hints)];
}

function expectedRelImports(target: string): string[] {
  const dir = posix.dirname(target);
  const base = stripExt(posix.basename(target));
  const siblings = ["index", "types", "utils", "theme", "config"].filter((s) => s !== base);
  const rels: string[] = [];

  // plausible relative imports from same folder.
  for (const s of siblings) {
    rels.push(`from "./${s}"`);
    rels.push(`from './${s}'`);
  }
  // plausible parent imports.
  rels.push('from "../"');
  rels.push("from '../'");
  rels.push('from "../index"');
  rels.push("from '../index'");
  // folder-specific.
  if (dir.endsWith("/components")) {
    rels.push('from "../theme"');
    rels.push("from '../theme'");
  }
  return rels;
}

function scoreBlobForTarget(target: string, blobText: string): Candidate {
  const reasons: string[] = [];
  let score = 0;

  const t = normalizeTargetPath(target);
  const suffix = t.split("/").slice(-3).join("/");

  if (blobText.includes(t) || blobText.includes(suffix)) {
    score += 100;
    reasons.push("path-match");
  }

  // Strong signal: file self-marker comment from Bun builds.
  if (blobText.includes(`// ${t}`)) {
    score += 80;
    reasons.push("self-marker");
  }

  if (t.startsWith("packages/tui/") && blobText.includes("@opentui/")) {
    score += 30;
    reasons.push("opentui");
  }

  if (t.includes("agent.ts") && (blobText.includes("export class Agent") || blobText.includes("AbortError"))) {
    score += 30;
    reasons.push("agent-sig");
  }

  for (const hint of getBasenameHints(t)) {
    if (hint.length >= 4 && blobText.includes(hint)) {
      score += 20;
      reasons.push(`basename:${hint}`);
      break;
    }
  }

  for (const rel of expectedRelImports(t)) {
    if (blobText.includes(rel)) {
      score += 10;
      reasons.push("rel-import");
      break;
    }
  }

  // Mild folder alignment bonus.
  if (t.startsWith("packages/core/") && /\b(core|Agent|tools|context)\b/.test(blobText)) score += 5;
  if (t.startsWith("packages/cove/") && /\b(cove|prompt|json|config)\b/.test(blobText)) score += 5;
  if (t.startsWith("packages/tui/") && /\b(React|tsx|opentui|theme|components)\b/.test(blobText)) score += 5;

  return { hash: "", score, reasons };
}

type ForcedMapping = {
  target: string;
  hash: string;
};

const FORCED_MAPPINGS: ForcedMapping[] = [
  // Known direct mappings from the recovery instructions
  { target: "tsconfig.base.json", hash: "6757b8e5e3a955fe55cad5d7763a67f092f3ec3b" },
  { target: "package.json", hash: "cf995d6719b0d7be84ac094b947fc38ebb2a033d" },
  { target: "packages/core/package.json", hash: "2990dd4010d07cac978a9e9a6fcdf06f1eda0cd2" },
  { target: "packages/tui/package.json", hash: "aabb91070b5dc88331eeec6b9711604789e0dcbd" },
  { target: "packages/tui/tsconfig.json", hash: "bf5a36ddb9d007ba9cb942af04983d448947c816" },
  { target: "scripts/build.ts", hash: "562ddb0a275fe4898af107bf183820e29da43ec8" },
  { target: "packages/core/src/agent.ts", hash: "1a985e182c368aa3d8ae23dd5737e4c71246572f" },
  { target: "packages/core/src/index.ts", hash: "ed11164a29cac996aa58ef37a3316bbb130ed706" },
  { target: "packages/core/src/context/repo-map.ts", hash: "50dc0c6088878085feec5b2a7ca421140600a3c1" },
  { target: "packages/core/src/tools/bash.ts", hash: "152029fa66b390d8391885fa171e55ce26dedd76" },
  { target: "packages/cove/src/config.ts", hash: "3b7faec3b55b0d3d1fc7d94b8b9a6b6377c70c86" },
  { target: "packages/cove/src/index.ts", hash: "e5b82ab7f5a076b5db7201b07948c3aaeae7cb7e" },
  { target: "packages/cove/src/json-mode.ts", hash: "66d38873545bad054d673d5ad4b1faeb8b930de6" },
  { target: "packages/cove/src/prompt.ts", hash: "0bf7d78b56c4bcc584c947343362b394ee76c009" },
  { target: "packages/cove/src/env.ts", hash: "962a794f9729507474a328a4f527ea8acf7b6e22" },
  { target: "packages/cove/src/benchmark-types.ts", hash: "8e695a86271390d6195442b9b0d53b6cbec0a45c" },
  { target: "packages/cove/src/benchmark.ts", hash: "270c4b01be7105f2f6ee108f43b2b138feb8bd40" },
  { target: "packages/cove/src/improve-types.ts", hash: "af1cfbabe8225fb73d4cc41db5c32d09f8b32682" },
  { target: "packages/cove/src/improve.ts", hash: "028834f82397189c4ad1c24c4e0d4ad2b17807b2" },
  { target: "packages/tui/src/index.tsx", hash: "04d60cbd1f9589a60aef453d087d03175c04a931" },
  { target: "packages/tui/src/theme.ts", hash: "83b5e216934eb2377b8bae391350dc8e2629759a" },
  { target: "packages/tui/src/components/TodoPanel.tsx", hash: "e4644cf9790a46354fafd0a65290a3ed88b18296" },
  { target: "packages/tui/src/App.tsx", hash: "b6345fc35e7ad9b556f078c9db3c83dc83a2c040" },
  // High-confidence direct greps
  { target: "packages/core/src/session.ts", hash: "b77912c63289ddac60fc400f3ebf767b746e4c7d" },
  { target: "packages/core/src/tracing.ts", hash: "0bc1f103141cdad58e035c987e5190fd198cba35" },
  { target: "packages/core/src/context/compaction.ts", hash: "5138dcf2d9d02af4e90573ba36a1b20a72511e6d" },
  { target: "packages/core/src/context/agents-md.ts", hash: "eddd32e43ce1ab73cbe7969c0709ce67e4873ab7" },
  { target: "packages/core/src/context/index.ts", hash: "71c9e6fe41f9ca230b1d8b8581f09a334396ee15" },
  { target: "packages/core/src/context/verify-config.ts", hash: "6daab5eb978ec969e52eae1327cabbf28d1237fd" },
  { target: "packages/core/src/llm/auth.ts", hash: "48c75c023febde541c34fa81c3455a5af937b3a5" },
  { target: "packages/core/src/llm/index.ts", hash: "315e88ec609307457b31a70b42e2727445b30299" },
  { target: "packages/core/src/llm/events.ts", hash: "adecf3684aeca636c73c616749daa17565dd1e71" },
  { target: "packages/core/src/llm/models.ts", hash: "9a1d098637d1ab173fd920bbbf2d4e8b651ad4c3" },
  { target: "packages/core/src/llm/router.ts", hash: "272b3a0a22b5f97c1144077f15f49ff5d0bdf668" },
  { target: "packages/core/src/llm/providers/unified.ts", hash: "ae4552f11760848c01733e8a22d192718cebb8c2" },
  { target: "packages/core/src/llm/types.ts", hash: "d47736704ce69fdd22f2176f6d678d6a03a1496a" },
  { target: "packages/core/src/semantic/index.ts", hash: "fa68ff2632394a6e0502e170c4d3f7c1efa681f6" },
  { target: "packages/core/src/semantic/parser.ts", hash: "687894859ea91cc208c3a6f4cd4527266fc474a2" },
  { target: "packages/core/src/semantic/symbols.ts", hash: "6317915f0c0bb8ebf6484b771f9d51f72c006c68" },
  { target: "packages/core/src/skills/index.ts", hash: "8974153918a79bb4c0b14b24b288f11d23e0762f" },
  { target: "packages/core/src/skills/discovery.ts", hash: "49ac275f94de5f91f2c9f7b17ebe2bc0b9d04684" },
  { target: "packages/core/src/skills/prompt.ts", hash: "4c0bf45a555054feb9dfda9f3a1af42db7e09a20" },
  { target: "packages/core/src/tools/apply-patch.ts", hash: "1b12cdf987d34d2954863c8ddba64da76592c544" },
  { target: "packages/core/src/tools/create-skill.ts", hash: "b5584ecd7462ad0fbef1501d48610d2b7306dd00" },
  { target: "packages/core/src/tools/find-references.ts", hash: "52d204e4b35ec6a1573ab501aba1557f9fac8716" },
  { target: "packages/core/src/tools/index.ts", hash: "2e865304da636af768951ddffe072d6e9220b9ce" },
  { target: "packages/core/src/tools/list-symbols.ts", hash: "060c12553490f4b36d7bd44059d98ca9cf9fa902" },
  { target: "packages/core/src/tools/subagent.ts", hash: "30adffebcb247a27ec44e026e66dc5a1e919b482" },
  { target: "packages/core/src/tools/types.ts", hash: "f120f7bb5df9b613d0012780e309dec43a6acf71" },
  { target: "packages/core/src/tools/diagnose.ts", hash: "93de806cdb4661efa66341af8723e9eed435e2ce" },
  { target: "packages/core/src/tools/edit.ts", hash: "49abd65568d9993a0a4c052af77d162103c70815" },
  { target: "packages/core/src/tools/find-definition.ts", hash: "90388912e77c13062fbd18da41fe4f4261a785c9" },
  { target: "packages/core/src/tools/glob.ts", hash: "47540ff123d312b9f1144a32e2913bdd820664cd" },
  { target: "packages/core/src/tools/grep.ts", hash: "1ef0572b39951fb6ecad758ef03c20bab65e4cf4" },
  { target: "packages/core/src/tools/learn.ts", hash: "d04b20e9634442e8a4e727b5a5d5c4567840be8b" },
  { target: "packages/core/src/tools/read.ts", hash: "d7a001c01ac831e8b1c487e98a66577c3f8d3ed8" },
  { target: "packages/core/src/tools/remember.ts", hash: "51ce191eb3aaf1933dd768a036c1fc27b8438ca9" },
  { target: "packages/core/src/tools/workspace-guard.ts", hash: "55eedc14988139ed69b78eefc0af378ffeb22d96" },
  { target: "packages/core/src/tools/write.ts", hash: "7bd08411c8e70064da85863bde75df7e53195389" },
  { target: "packages/tui/src/components/ApiKeyInput.tsx", hash: "98cd59c1fe1acef21412fda4d23198d5690171ae" },
  { target: "packages/tui/src/components/AuthSetup.tsx", hash: "3c697b2c39b115db2af591cb557fc7619a84fca0" },
  { target: "packages/tui/src/components/Chat.tsx", hash: "0b956454fd8be7345219608dd65d7b6c9479136b" },
  { target: "packages/tui/src/components/DiffViewer.tsx", hash: "084180602930bc8018af12438c91d22bcf9ec910" },
  { target: "packages/tui/src/components/Header.tsx", hash: "1db99bc142f97422670f7b5cc574256fa6743d35" },
  { target: "packages/tui/src/components/Input.tsx", hash: "4f118211e13ea612004c706091e7147dc0dd21ae" },
  { target: "packages/tui/src/components/Message.tsx", hash: "0358d2e197e8f38a006f5f94affd63cbccc192b1" },
  { target: "packages/tui/src/components/SetupGuide.tsx", hash: "af7e17b23f8f55eb5e502c52cadc8236a43f4f50" },
  { target: "packages/tui/src/components/StatusBar.tsx", hash: "934cfebc4e62f5e161cbb69e0186de889b394560" },
  { target: "packages/tui/src/components/SubagentDetail.tsx", hash: "97d43f45d294b712885fbe73889808c0ce687cf7" },
  { target: "packages/tui/src/dialogs/ConfirmDialog.tsx", hash: "f670c6d3969101d9272eecbae7af20e4e5c1290d" },
  { target: "packages/tui/src/dialogs/RetryDialog.tsx", hash: "53d82b53384281b532f14819cfe1e1ac10a31535" },
  { target: "packages/tui/src/dialogs/Sessions.tsx", hash: "4770d53609c81b9ee6a5c23afa6422e249e78b27" },
  { target: "packages/tui/src/dialogs/Help.tsx", hash: "ca9e213d6922662e75580103a4eb065605c67754" },
  { target: "packages/tui/src/components/index.ts", hash: "450629bf175e041b17d18ebc1475f3cb62e32506" },
  { target: "packages/tui/src/components/MessagePager.tsx", hash: "37955794ffcd4cc7758245d4af601fcc868728ab" },
  { target: "packages/tui/src/components/SubagentPanel.tsx", hash: "d593ab49d7059eb27e4dd24d92c48e84ef73adec" },
  { target: "packages/tui/src/components/SubagentList.tsx", hash: "85a8ca17b7f7277cc203ad3af46d4ac8dea544ae" },
  { target: "packages/tui/src/components/ThinkingIndicator.tsx", hash: "cf1f427fa823c234b7b87bf8703a9cf8e39f1ce6" },
  // Core utils (verified recovered sources)
  { target: "packages/core/src/utils/index.ts", hash: "886ce02a8c6e43e15eadedea841452d39140652c" },
  { target: "packages/core/src/utils/truncate.ts", hash: "febab8c455887214e11cf45a9c7d12d7ea0568e1" },
  { target: "packages/core/src/utils/test-frameworks.ts", hash: "cbe33995df7204f099fc05512b610fe79f9b76a2" },
  { target: "packages/core/src/utils/RetryConfig.ts", hash: "33b5312fa0a9c210f19b9a6f1c74a3b7e7c597be" },
  // Known missing indexes
];

function applyForcedMappings(
  targets: string[],
  unused: Set<string>,
  byHash: Map<string, { hash: string; path: string; text: string }>
): Array<{ target: string; hash: string; score: number; reasons: string[] }> {
  const out: Array<{ target: string; hash: string; score: number; reasons: string[] }> = [];
  const wanted = new Set(targets.map((t) => normalizeTargetPath(t).replace(/^\.\//, "")));
  for (const fm of FORCED_MAPPINGS) {
    const target = normalizeTargetPath(fm.target);
    if (!wanted.has(target)) continue;
    const blob = byHash.get(fm.hash);
    if (!blob) continue;
    if (!unused.has(fm.hash)) continue;
    if (isNextJsBlob(blob.text) || looksLikeHugeArtifact(blob.text)) continue;
    unused.delete(fm.hash);
    out.push({ target, hash: fm.hash, score: 999, reasons: ["forced"] });
  }
  return out;
}

function mkdirpForFile(workspaceRel: string): void {
  const { mkdirSync } = require("fs") as typeof import("fs");
  const { dirname } = require("path") as typeof import("path");
  const d = dirname(workspaceRel);
  if (d && d !== ".") mkdirSync(d, { recursive: true });
}

function writeMappedFiles(
  mapped: Array<{ target: string; hash: string }>,
  byHash: Map<string, { hash: string; path: string; text: string }>
): void {
  const { writeFileSync } = require("fs") as typeof import("fs");
  for (const m of mapped) {
    const t = m.target.replace(/^\.\//, "");
    const blob = byHash.get(m.hash);
    if (!blob) continue;
    mkdirpForFile(t);
    writeFileSync(t, blob.text);
  }
}

function main() {
  const targets = readLines("/tmp/targets.txt").map(normalizeTargetPath);
  const recoveredDir = "recovered";
  const recoveredFiles = readdirSync(recoveredDir)
    .filter((f) => f.endsWith(".txt"))
    .sort();

  const blobs: Array<{ hash: string; path: string; text: string }> = [];
  for (const file of recoveredFiles) {
    const hash = file.replace(/\.txt$/, "");
    const p = join(recoveredDir, file);
    const text = readFileSync(p, "utf8");
    if (isNextJsBlob(text)) continue;
    if (looksLikeHugeArtifact(text)) continue;
    // Keep JSON/tsconfig/package.json too, but prefer actual sources.
    blobs.push({ hash, path: p, text });
  }

  const unused = new Set(blobs.map((b) => b.hash));
  const byHash = new Map(blobs.map((b) => [b.hash, b] as const));

  const mapped: Array<{ target: string; hash: string; score: number; reasons: string[] }> = [];
  const unmapped: string[] = [];
  const threshold = 25;

  // First, apply forced mappings.
  mapped.push(...applyForcedMappings(targets, unused, byHash));

  const mappedTargets = new Set(mapped.map((m) => m.target));
  for (const target of targets) {
    // Skip if already mapped.
    if (mappedTargets.has(target)) continue;
    let best: Candidate & { hash: string } | null = null;
    const candidates: Array<Candidate & { hash: string }> = [];
    for (const b of blobs) {
      if (!unused.has(b.hash)) continue;
      // Bias: if target is TS/TSX, skip blobs that don't look like TS/JS unless it's config.
      const isConfig = target.endsWith("package.json") || target.endsWith(".json") || target.endsWith(".md") || target.endsWith(".txt");
      if (!isConfig && !isProbablyTextSource(b.text)) continue;

      const cand = scoreBlobForTarget(target, b.text);
      cand.hash = b.hash;
      candidates.push({ ...cand, hash: b.hash });
      if (!best || cand.score > best.score) best = { ...cand, hash: b.hash };
    }

    if (best && best.score >= threshold) {
      unused.delete(best.hash);
      mapped.push({ target, hash: best.hash, score: best.score, reasons: best.reasons });
      mappedTargets.add(target);
    } else {
      unmapped.push(target);
      const top = candidates
        .sort((a, b) => b.score - a.score)
        .slice(0, 5)
        .map((c) => `${c.hash}:${c.score}`)
        .join(", ");
      // Print inline report line; full report emitted at end.
      console.log(`[unmapped] ${target} top: ${top}`);
    }
  }

  console.log("\n=== MAPPED ===");
  for (const m of mapped.sort((a, b) => a.target.localeCompare(b.target))) {
    const blob = byHash.get(m.hash);
    const size = blob ? blob.text.length : 0;
    console.log(`${m.target} <- ${m.hash}.txt (score ${m.score}, ${size} bytes, ${m.reasons.join("+")})`);
  }

  console.log("\n=== UNMAPPED TARGETS ===");
  for (const t of unmapped.filter((t) => !mappedTargets.has(t))) console.log(t);
  const trueUnmappedCount = unmapped.filter((t) => !mappedTargets.has(t)).length;
  console.log(`\nTotals: targets=${targets.length} mapped=${mappedTargets.size} unmapped=${trueUnmappedCount} blobs_considered=${blobs.length}`);

  // Optional write-out: `COVE_RECOVER_WRITE=1 bun scripts/recover-map.ts`
  if (process.env.COVE_RECOVER_WRITE === "1") {
    const toWrite = mapped.map((m) => ({ target: m.target, hash: m.hash }));
    writeMappedFiles(toWrite, byHash);
  }
}

main();
