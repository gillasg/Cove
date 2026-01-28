#!/usr/bin/env bun
import { $ } from "bun";
import path from "path";
import fs from "fs";

const root = path.resolve(import.meta.dir, "..");
const pkgPath = path.join(root, "packages/cove/package.json");

// Read current package.json
const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf-8"));
const [major, minor, patch] = pkg.version.split(".").map(Number);
const newVersion = `${major}.${minor}.${patch + 1}`;

console.log(`Bumping version: ${pkg.version} → ${newVersion}`);

// Update version
pkg.version = newVersion;
fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");

// Build
console.log("\nBuilding...");
await $`bun run build`.cwd(root);

// Publish
console.log("\nPublishing to npm...");
await $`npm publish --access public`.cwd(path.join(root, "packages/cove"));

console.log(`\n✓ Published cove@${newVersion}`);
