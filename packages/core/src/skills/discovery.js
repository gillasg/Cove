import { readdir, readFile } from "fs/promises";
import { join } from "path";
/**
 * Discover skills from .cove/skills/ directories in cwd and parents.
 * Skills are defined as SKILL.md files with frontmatter containing name and description.
 */
export async function discoverSkills(cwd) {
    const skills = [];
    const skillsDir = join(cwd, ".cove", "skills");
    try {
        const entries = await readdir(skillsDir, { withFileTypes: true });
        for (const entry of entries) {
            if (entry.isFile() && entry.name.endsWith(".md")) {
                const filePath = join(skillsDir, entry.name);
                const skill = await parseSkillFile(filePath);
                if (skill) {
                    skills.push(skill);
                }
            }
        }
    }
    catch {
        // No skills directory found, that's fine
    }
    return skills;
}
async function parseSkillFile(filePath) {
    try {
        const content = await readFile(filePath, "utf-8");
        // Check for YAML frontmatter
        if (!content.startsWith("---")) {
            return null;
        }
        const endIndex = content.indexOf("---", 3);
        if (endIndex === -1) {
            return null;
        }
        const frontmatter = content.slice(3, endIndex).trim();
        const lines = frontmatter.split("\n");
        let name = "";
        let description = "";
        for (const line of lines) {
            const colonIndex = line.indexOf(":");
            if (colonIndex === -1)
                continue;
            const key = line.slice(0, colonIndex).trim();
            const value = line.slice(colonIndex + 1).trim().replace(/^["']|["']$/g, "");
            if (key === "name")
                name = value;
            if (key === "description")
                description = value;
        }
        if (!name || !description) {
            return null;
        }
        return { name, description, location: filePath };
    }
    catch {
        return null;
    }
}
