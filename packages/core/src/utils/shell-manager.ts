export type BackgroundShell = {
  id: string;
  command: string;
  startedAt: number;
};

export class ShellManager {
  private shells: BackgroundShell[] = [];

  list(): BackgroundShell[] {
    return [...this.shells];
  }

  register(command: string): BackgroundShell {
    const shell: BackgroundShell = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      command,
      startedAt: Date.now(),
    };
    this.shells.push(shell);
    return shell;
  }

  remove(id: string): void {
    this.shells = this.shells.filter((s) => s.id !== id);
  }

  killAll(): void {
    // Minimal implementation: tools/bash currently owns process lifecycle.
    // We only track metadata here.
    this.shells = [];
  }
}

export const shellManager = new ShellManager();
