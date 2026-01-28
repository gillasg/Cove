#!/usr/bin/env bun
import path from "path";

const root = path.resolve(import.meta.dir, "..");

const result = await Bun.build({
  entrypoints: [path.join(root, "packages/cove/src/index.ts")],
  outdir: path.join(root, "packages/cove/dist"),
  target: "bun",
  minify: true,
  external: ["@opentui/core", "@opentui/react", "react"],
  plugins: [
    {
      name: "workspace-resolver",
      setup(build) {
        build.onResolve({ filter: /^@cove\// }, (args) => {
          const pkg = args.path.replace("@cove/", "");
          const ext = pkg === "tui" ? "tsx" : "ts";
          return {
            path: path.join(root, `packages/${pkg}/src/index.${ext}`),
          };
        });
      },
    },
  ],
});

if (!result.success) {
  console.error("Build failed:");
  for (const log of result.logs) {
    console.error(log);
  }
  process.exit(1);
}

console.log("✓ Build complete: packages/cove/dist/index.js");
