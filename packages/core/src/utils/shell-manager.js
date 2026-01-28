export class ShellManager {
    shells = [];
    list() {
        return [...this.shells];
    }
    register(command) {
        const shell = {
            id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
            command,
            startedAt: Date.now(),
        };
        this.shells.push(shell);
        return shell;
    }
    remove(id) {
        this.shells = this.shells.filter((s) => s.id !== id);
    }
    killAll() {
        // Minimal implementation: tools/bash currently owns process lifecycle.
        // We only track metadata here.
        this.shells = [];
    }
}
export const shellManager = new ShellManager();
