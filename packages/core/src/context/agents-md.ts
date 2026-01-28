import { homedir } from "os";
import { join } from "path";

interface AgentsMdFile {
  path: string;
  content: string;
}

export async function discoverAgentsMd(cwd: string): Promise<AgentsMdFile[]> {
  const files: AgentsMdFile[] = [];

  const paths = [
    { path: join(homedir(), ".cove", "AGENTS.md"), label: "~/.cove/AGENTS.md" },
    { path: join(cwd, "AGENTS.md"), label: "./AGENTS.md" },
  ];

  for (const { path, label } of paths) {
    const file = Bun.file(path);
    if (await file.exists()) {
      const content = await file.text();
      files.push({ path: label, content });
    }
  }

  return files;
}

export function buildAgentsContext(files: AgentsMdFile[]): string {
  if (files.length === 0) {
    return "";
  }

  const sections = files.map(
    ({ path, content }) => `## ${path}\n\n${content.trim()}`
  );

  return `# Project Context\n\n${sections.join("\n\n")}`;
}
